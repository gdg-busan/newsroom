import { z } from 'zod';

/** 행사 날짜 기준 일수. 음수는 앞, 양수는 뒤. 기준일은 항목마다 다르다(명세 §5). */
export const DAY_BOUNDS = [1, 90] as const;
export const COUNTDOWN_MAX_ITEMS = 5;
const day = z
  .number()
  .int()
  .refine((n) => Math.abs(n) >= DAY_BOUNDS[0] && Math.abs(n) <= DAY_BOUNDS[1]);
const offset = z.object({ enabled: z.boolean(), offsetDays: day });

export const autoScheduleSchema = z.object({
  teaser: offset,
  recruitOpen: offset,
  speakerCall: offset,
  deadlineReminder: offset,
  countdown: z.object({
    enabled: z.boolean(),
    days: z.array(z.number().int().min(1).max(60)).min(1).max(COUNTDOWN_MAX_ITEMS),
  }),
  dayBefore: offset,
  review: offset,
  draftLeadDays: z.number().int().min(1).max(14),
  publishTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
});
export type AutoSchedule = z.infer<typeof autoScheduleSchema>;

export const DEFAULT_AUTO_SCHEDULE: AutoSchedule = {
  teaser: { enabled: true, offsetDays: -21 },
  recruitOpen: { enabled: true, offsetDays: -14 },
  speakerCall: { enabled: false, offsetDays: -28 },
  deadlineReminder: { enabled: true, offsetDays: -2 },
  countdown: { enabled: true, days: [7, 3] },
  dayBefore: { enabled: true, offsetDays: -1 },
  review: { enabled: true, offsetDays: 2 },
  draftLeadDays: 3,
  publishTime: '10:00',
};

/** 항목마다 따로 검사한다. 깨진 항목만 기본값으로 돌아가고 나머지는 저장된 값을 쓴다. */
export function effectiveAutoSchedule(settings?: { autoSchedule?: unknown } | null): AutoSchedule {
  const stored = z.record(z.string(), z.unknown()).safeParse(settings?.autoSchedule).data ?? {};
  const out = { ...DEFAULT_AUTO_SCHEDULE } as Record<string, unknown>;
  for (const k of Object.keys(DEFAULT_AUTO_SCHEDULE) as (keyof AutoSchedule)[]) {
    const parsed = autoScheduleSchema.shape[k].safeParse(stored[k]);
    if (parsed.success) out[k] = parsed.data;
  }
  return out as AutoSchedule;
}
