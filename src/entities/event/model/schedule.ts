import { z } from 'zod';
import { EVENT_STAGES, type EventStage, stagePostId } from '@/entities/post/@x/event';
import { type AutoSchedule, COUNTDOWN_MAX_ITEMS } from '@/entities/settings/@x/event';
import { addSeoulDays, isDateString, seoulDaysBetween } from '@/shared/lib/date';
import { confirmedPublicInfo } from './public-info';
import type { Event, PublicFieldKey } from './schema';

export type OffsetStage = Exclude<EventStage, 'countdown'>;
const OFFSET_STAGES = EVENT_STAGES.filter((s): s is OffsetStage => s !== 'countdown');

/**
 * 행사에 저장하는 단계별 일정. `offsetDays`는 만들 때의 설정 값을 옮긴 것이라 설정을 바꿔도 이 행사는 그대로다.
 * `custom`이면 운영진이 정한 `dueDate`를 쓰고, 아니면 행사 날짜(모집 오픈·마감 리마인드는 신청 기간)로 다시 계산한다.
 */
const stageEntrySchema = z.object({
  enabled: z.boolean(),
  offsetDays: z.number().int(),
  custom: z.boolean(),
  dueDate: z.string().nullable(),
});
/** 카운트다운은 D-값 목록이다. `off`는 끈 D-값. */
const countdownEntrySchema = z.object({
  enabled: z.boolean(),
  days: z.array(z.number().int().min(1)),
  off: z.array(z.number().int()).default([]),
});
export type EventSchedule = Record<OffsetStage, z.infer<typeof stageEntrySchema>> & {
  countdown: z.infer<typeof countdownEntrySchema>;
};

/** 설정 값으로 만든 일정. 새 행사는 `enabled`를 설정대로, 기존 행사는 모두 끈다. */
export function initialSchedule(auto: AutoSchedule, useDefaults: boolean): EventSchedule {
  const stages = Object.fromEntries(
    OFFSET_STAGES.map((s) => [
      s,
      {
        enabled: useDefaults && auto[s].enabled,
        offsetDays: auto[s].offsetDays,
        custom: false,
        dueDate: null,
      },
    ]),
  ) as Record<OffsetStage, z.infer<typeof stageEntrySchema>>;
  return {
    ...stages,
    countdown: {
      enabled: useDefaults && auto.countdown.enabled,
      days: [...auto.countdown.days],
      off: [],
    },
  };
}

/** 저장된 일정. 없거나 깨진 단계는 꺼진 기본값으로 본다. */
export function readSchedule(event: Pick<Event, 'schedule'>, auto: AutoSchedule): EventSchedule {
  const base = initialSchedule(auto, false);
  const stored = event.schedule ?? {};
  for (const s of OFFSET_STAGES) {
    const parsed = stageEntrySchema.safeParse(stored[s]);
    if (parsed.success) base[s] = parsed.data;
  }
  const cd = countdownEntrySchema.safeParse(stored.countdown);
  if (cd.success) base.countdown = cd.data;
  return base;
}

/** 단계마다 공개 확정이 필요한 항목(명세 §5). 발표 신청 링크는 신청 링크를 같이 쓴다. */
export const STAGE_REQUIRED_FIELDS: Record<EventStage, PublicFieldKey[]> = {
  teaser: ['name', 'date'],
  recruitOpen: ['name', 'date', 'signupUrl'],
  speakerCall: ['name', 'date', 'signupUrl'],
  deadlineReminder: ['name', 'signupUrl'],
  countdown: ['name', 'date', 'signupUrl'],
  dayBefore: ['name', 'date', 'startTime', 'venue'],
  review: ['name'],
};

export type ScheduleState = 'planned' | 'due' | 'past' | 'needsConfirm' | 'exists';
export type ScheduleRow = {
  stage: EventStage;
  /** 카운트다운의 D-값. */
  day?: number;
  postId: string;
  dueDate: string | null;
  enabled: boolean;
  custom: boolean;
  state: ScheduleState;
};
export type RowKey = { stage: EventStage; day?: number };

function computedDueDate(event: Event, stage: OffsetStage, offsetDays: number): string | null {
  const info = confirmedPublicInfo(event);
  if (stage === 'recruitOpen' && isDateString(info.signupOpens)) return info.signupOpens;
  if (stage === 'deadlineReminder') {
    return isDateString(info.signupCloses) ? addSeoulDays(info.signupCloses, offsetDays) : null;
  }
  // 예정일 계산에는 확정 전 날짜도 쓴다. 글에 쓸 수 있는지는 `needsConfirm`이 따로 본다.
  const date = event.public.date.value;
  return isDateString(date) ? addSeoulDays(date, offsetDays) : null;
}

/**
 * 단계·D-값마다 한 줄. `today`는 서울 날짜(YYYY-MM-DD).
 * 예정일 당일부터는 `past`다. 초안을 승인할 시간이 없으므로 자동으로 만들지 않는다.
 * `awaitingPhotos`(앨범 링크는 있는데 고른 사진이 없음)면 후기는 사진을 기다리도록 `needsConfirm`이다.
 * 사진은 이 엔티티가 읽지 않으므로 위 계층이 계산해 넘긴다.
 */
export function computeSchedule(
  event: Event,
  auto: AutoSchedule,
  today: string,
  existingPostIds: ReadonlySet<string> = new Set(),
  opts: { awaitingPhotos?: boolean } = {},
): ScheduleRow[] {
  const schedule = readSchedule(event, auto);
  const info = confirmedPublicInfo(event);
  const reviewReady = !!(event.retro.trim() || event.surveySummary.trim()) && !opts.awaitingPhotos;
  const state = (stage: EventStage, postId: string, dueDate: string | null): ScheduleState => {
    if (existingPostIds.has(postId)) return 'exists';
    if (dueDate && today >= dueDate) return 'past';
    const missing = STAGE_REQUIRED_FIELDS[stage].some((k) => !info[k]);
    if (!dueDate || missing || (stage === 'review' && !reviewReady)) return 'needsConfirm';
    return addSeoulDays(dueDate, -auto.draftLeadDays) <= today ? 'due' : 'planned';
  };

  return EVENT_STAGES.flatMap((stage): ScheduleRow[] => {
    if (stage === 'countdown') {
      const { enabled, days, off } = schedule.countdown;
      const date = event.public.date.value;
      return [...days]
        .sort((a, b) => b - a)
        .map((day) => {
          const postId = stagePostId(event.id, stage, day);
          const dueDate = isDateString(date) ? addSeoulDays(date, -day) : null;
          return {
            stage,
            day,
            postId,
            dueDate,
            enabled: enabled && !off.includes(day),
            custom: false,
            state: state(stage, postId, dueDate),
          };
        });
    }
    const entry = schedule[stage];
    const postId = stagePostId(event.id, stage);
    const dueDate =
      entry.custom && entry.dueDate
        ? entry.dueDate
        : computedDueDate(event, stage, entry.offsetDays);
    return [
      {
        stage,
        postId,
        dueDate,
        enabled: entry.enabled,
        custom: entry.custom,
        state: state(stage, postId, dueDate),
      },
    ];
  });
}

/** 한 줄을 켜거나 끈 일정. 카운트다운은 D-값마다 끈다. */
export function setRowEnabled(
  event: Event,
  auto: AutoSchedule,
  { stage, day }: RowKey,
  on: boolean,
): EventSchedule {
  const s = readSchedule(event, auto);
  if (stage !== 'countdown') return { ...s, [stage]: { ...s[stage], enabled: on } };
  const cd = s.countdown;
  // 꺼져 있던 카운트다운을 한 줄만 켜면 나머지 D-값은 끈 채로 둔다.
  const off = cd.enabled ? cd.off : cd.days;
  return {
    ...s,
    countdown: {
      ...cd,
      enabled: cd.enabled || on,
      off: on ? off.filter((d) => d !== day) : [...new Set([...off, day as number])],
    },
  };
}

/** 카운트다운 D-값 범위. 설정 검증(`autoScheduleSchema`)과 같다. */
export const COUNTDOWN_DAY_BOUNDS = [1, 60] as const;

/**
 * 예정일을 바꾼 일정. 단계는 `custom`이 되어 행사 날짜가 바뀌어도 그대로다.
 * 카운트다운은 D-값이 바뀐다(행사 날짜 기준). 범위 밖이거나 이미 있는 D-값이면 `null`.
 */
export function setRowDueDate(
  event: Event,
  auto: AutoSchedule,
  { stage, day }: RowKey,
  dueDate: string,
): EventSchedule | null {
  if (!isDateString(dueDate)) return null;
  const s = readSchedule(event, auto);
  if (stage !== 'countdown') return { ...s, [stage]: { ...s[stage], custom: true, dueDate } };
  const date = event.public.date.value;
  if (!isDateString(date)) return null;
  const next = seoulDaysBetween(dueDate, date);
  const cd = s.countdown;
  if (next < COUNTDOWN_DAY_BOUNDS[0] || next > COUNTDOWN_DAY_BOUNDS[1]) return null;
  if (next !== day && cd.days.includes(next)) return null;
  const swap = (d: number) => (d === day ? next : d);
  return { ...s, countdown: { ...cd, days: cd.days.map(swap), off: cd.off.map(swap) } };
}

/** 직접 바꾼 예정일을 지우고 계산값으로 돌린다. */
export function resetRowDueDate(
  event: Event,
  auto: AutoSchedule,
  stage: OffsetStage,
): EventSchedule {
  const s = readSchedule(event, auto);
  return { ...s, [stage]: { ...s[stage], custom: false, dueDate: null } };
}

/**
 * 카운트다운 D-값을 더한다. 더한 D-값은 켠다. 범위(1~60) 밖이거나 이미 있거나
 * 개수가 설정 한도(`COUNTDOWN_MAX_ITEMS`)를 넘으면 `null`.
 */
export function addCountdownDay(
  event: Event,
  auto: AutoSchedule,
  day: number,
): EventSchedule | null {
  const s = readSchedule(event, auto);
  const { days } = s.countdown;
  const [min, max] = COUNTDOWN_DAY_BOUNDS;
  if (!Number.isInteger(day) || day < min || day > max) return null;
  if (days.includes(day) || days.length >= COUNTDOWN_MAX_ITEMS) return null;
  const added = {
    ...event,
    schedule: { ...s, countdown: { ...s.countdown, days: [...days, day] } },
  };
  return setRowEnabled(added, auto, { stage: 'countdown', day }, true);
}

/** 카운트다운 D-값을 뺀다. 이미 만든 그 D-값 글은 그대로 둔다. */
export function removeCountdownDay(event: Event, auto: AutoSchedule, day: number): EventSchedule {
  const s = readSchedule(event, auto);
  const cd = s.countdown;
  return {
    ...s,
    countdown: {
      ...cd,
      days: cd.days.filter((d) => d !== day),
      off: cd.off.filter((d) => d !== day),
    },
  };
}
