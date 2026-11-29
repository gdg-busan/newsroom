import { describe, expect, test } from 'vitest';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings/@x/event';
import { makeEvent } from './factories';
import {
  addCountdownDay,
  computeSchedule,
  initialSchedule,
  removeCountdownDay,
  resetRowDueDate,
  setRowDueDate,
  setRowEnabled,
} from './schedule';
import { eventSchema } from './schema';

const auto = DEFAULT_AUTO_SCHEDULE;
const ok = { confirmed: true };
/** 행사일 2027-01-30, 자동 일정이 켜진 새 행사. 장소까지 모두 확정. */
const event = (overrides: Parameters<typeof makeEvent>[0] = {}) =>
  makeEvent(
    {
      name: { value: '빌더 데이', ...ok },
      date: { value: '2027-01-30', ...ok },
      startTime: { value: '14:00', ...ok },
      venue: { value: '부산 어딘가', ...ok },
      signupUrl: { value: 'https://example.com/a', ...ok },
      ...overrides,
    },
    { schedule: initialSchedule(auto, true), retro: '회고 메모' },
  );
const row = (rows: ReturnType<typeof computeSchedule>, stage: string, day?: number) =>
  rows.find((r) => r.stage === stage && r.day === day);

describe('computeSchedule', () => {
  test('기본값으로 행사일 기준 예정일을 계산한다', () => {
    const rows = computeSchedule(event(), auto, '2026-12-01');
    expect(Object.fromEntries(rows.map((r) => [`${r.stage}${r.day ?? ''}`, r.dueDate]))).toEqual({
      teaser: '2027-01-09',
      recruitOpen: '2027-01-16',
      speakerCall: '2027-01-02',
      deadlineReminder: null,
      countdown7: '2027-01-23',
      countdown3: '2027-01-27',
      dayBefore: '2027-01-29',
      review: '2027-02-01',
    });
    expect(row(rows, 'speakerCall')?.enabled).toBe(false);
    expect(row(rows, 'teaser')?.state).toBe('planned');
  });

  test('공개 확정된 신청 시작일·마감일을 기준으로 쓴다', () => {
    const rows = computeSchedule(
      event({
        signupOpens: { value: '2027-01-05', ...ok },
        signupCloses: { value: '2027-01-25', ...ok },
      }),
      auto,
      '2026-12-01',
    );
    expect(row(rows, 'recruitOpen')?.dueDate).toBe('2027-01-05');
    expect(row(rows, 'deadlineReminder')?.dueDate).toBe('2027-01-23');
  });

  test('확정하지 않은 신청 시작일은 쓰지 않는다', () => {
    const rows = computeSchedule(
      event({ signupOpens: { value: '2027-01-05', confirmed: false } }),
      auto,
      '2026-12-01',
    );
    expect(row(rows, 'recruitOpen')?.dueDate).toBe('2027-01-16');
  });

  test('행사 10일 전이면 광고는 지남, 3일 안에 오는 카운트다운은 곧 생성이다', () => {
    const rows = computeSchedule(event(), auto, '2027-01-20');
    expect(row(rows, 'teaser')?.state).toBe('past');
    expect(row(rows, 'countdown', 7)?.state).toBe('due');
    expect(row(rows, 'countdown', 3)?.state).toBe('planned');
  });

  test('장소가 확정되지 않았으면 전날 안내는 확정 필요다', () => {
    const rows = computeSchedule(
      event({ venue: { value: '미정', confirmed: false } }),
      auto,
      '2027-01-27',
    );
    expect(row(rows, 'dayBefore')?.state).toBe('needsConfirm');
  });

  test('회고는 회고나 만족도 요약이 있어야 한다', () => {
    const e = { ...event(), retro: '', surveySummary: '' };
    expect(row(computeSchedule(e, auto, '2027-01-30'), 'review')?.state).toBe('needsConfirm');
  });

  test('사진을 기다리면 회고가 있어도 후기는 확정 필요이고, 아니면 지금처럼 곧 생성이다', () => {
    const rows = (awaitingPhotos?: boolean) =>
      computeSchedule(event(), auto, '2027-01-30', new Set(), { awaitingPhotos });
    expect(row(rows(true), 'review')?.state).toBe('needsConfirm');
    expect(row(rows(true), 'dayBefore')?.state).not.toBe('needsConfirm');
    expect(row(rows(), 'review')?.state).toBe('due');
  });

  test('글이 있으면 글 있음이고 카운트다운은 D-값마다 따로 본다', () => {
    const rows = computeSchedule(event(), auto, '2027-01-20', new Set(['e1__countdown_d7']));
    expect(row(rows, 'countdown', 7)).toMatchObject({
      state: 'exists',
      postId: 'e1__countdown_d7',
    });
    expect(row(rows, 'countdown', 3)?.postId).toBe('e1__countdown_d3');
  });

  test('직접 바꾼 예정일은 행사 날짜를 바꿔도 그대로다', () => {
    const before = event();
    const schedule = setRowDueDate(before, auto, { stage: 'teaser' }, '2027-01-02') ?? undefined;
    const moved = event({ date: { value: '2027-02-27', ...ok } });
    const rows = computeSchedule({ ...moved, schedule }, auto, '2026-12-01');
    expect(row(rows, 'teaser')).toMatchObject({ dueDate: '2027-01-02', custom: true });
    expect(row(rows, 'dayBefore')?.dueDate).toBe('2027-02-26');
  });

  test('카운트다운 예정일을 바꾸면 D-값이 바뀐다', () => {
    const schedule =
      setRowDueDate(event(), auto, { stage: 'countdown', day: 7 }, '2027-01-25') ?? undefined;
    const rows = computeSchedule({ ...event(), schedule }, auto, '2026-12-01');
    expect(rows.filter((r) => r.stage === 'countdown').map((r) => r.day)).toEqual([5, 3]);
  });

  test('일정이 없는 기존 행사는 모든 단계를 끈 상태로 본다', () => {
    const { schedule: _, ...legacy } = event();
    expect(computeSchedule(legacy, auto, '2027-01-20').every((r) => !r.enabled)).toBe(true);
  });

  test('기존 행사에서 한 단계만 켤 수 있다', () => {
    const { schedule: _, ...legacy } = event();
    const schedule = setRowEnabled(legacy, auto, { stage: 'countdown', day: 3 }, true);
    const rows = computeSchedule({ ...legacy, schedule }, auto, '2027-01-20');
    expect(rows.filter((r) => r.enabled).map((r) => `${r.stage}${r.day ?? ''}`)).toEqual([
      'countdown3',
    ]);
  });
});

test('신청 기간이 없는 예전 행사 문서도 읽는다', () => {
  const { signupOpens: _, signupCloses: __, ...pub } = makeEvent().public;
  const parsed = eventSchema.parse({ ...makeEvent(), public: pub });
  expect(parsed.public.signupOpens).toEqual({ value: '', confirmed: false });
  expect(parsed.schedule).toBeUndefined();
});

describe('일정 바꾸기', () => {
  test('직접 바꾼 예정일을 계산값으로 되돌린다', () => {
    const custom = {
      ...event(),
      schedule: setRowDueDate(event(), auto, { stage: 'teaser' }, '2027-01-02') ?? undefined,
    };
    const schedule = resetRowDueDate(custom, auto, 'teaser');
    expect(
      row(computeSchedule({ ...custom, schedule }, auto, '2026-12-01'), 'teaser'),
    ).toMatchObject({
      dueDate: '2027-01-09',
      custom: false,
    });
  });

  test('카운트다운 D-값을 더하고 뺀다. 1~60, 최대 5개, 겹치지 않게', () => {
    const e = event();
    const added = addCountdownDay(e, auto, 14);
    expect(added?.countdown.days).toEqual([7, 3, 14]);
    expect(addCountdownDay(e, auto, 7)).toBeNull();
    expect(addCountdownDay(e, auto, 61)).toBeNull();
    expect(addCountdownDay(e, auto, 0)).toBeNull();
    const full = {
      ...e,
      schedule: { ...e.schedule, countdown: { enabled: true, days: [1, 2, 3, 4, 5], off: [] } },
    };
    expect(addCountdownDay(full, auto, 6)).toBeNull();
    const removed = removeCountdownDay({ ...e, schedule: added ?? undefined }, auto, 7);
    expect(removed.countdown).toMatchObject({ days: [3, 14] });
  });

  test('일정이 꺼진 기존 행사에 D-값을 더하면 그 D-값만 켠다', () => {
    const { schedule: _, ...legacy } = event();
    const schedule = addCountdownDay(legacy, auto, 10) ?? undefined;
    const rows = computeSchedule({ ...legacy, schedule }, auto, '2026-12-01');
    expect(rows.filter((r) => r.enabled).map((r) => r.day)).toEqual([10]);
  });
});
