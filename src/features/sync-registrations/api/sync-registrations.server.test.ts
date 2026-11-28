import { expect, test, vi } from 'vitest';
import { type Event, makeEvent } from '@/entities/event';
import { syncOneEvent, syncRegistrations } from './sync-registrations.server';

const linked = (count: number | null = null) => ({
  ticketa: { eventId: 't1', registeredCount: count, syncedAt: null },
});
const withCap = (value: string, confirmed = true) => ({ capacity: { value, confirmed } });

function fakeSyncDeps(o: {
  events: Event[];
  count?: number | Error;
  hasReminder?: boolean;
  failReminder?: boolean;
}) {
  const saved: { eventId: string; patch: { ticketa: Event['ticketa'] } }[] = [];
  const requested: string[] = [];
  return {
    saved,
    requested,
    listEvents: async () => o.events,
    countActiveTickets: vi.fn(async () => {
      if (o.count instanceof Error) throw o.count;
      return o.count ?? 0;
    }),
    savePatch: async (eventId: string, patch: { ticketa: Event['ticketa'] }) =>
      void saved.push({ eventId, patch }),
    hasReminderPost: async () => o.hasReminder ?? false,
    requestReminder: async (eventId: string) => {
      if (o.failReminder) throw new Error('x');
      requested.push(eventId);
    },
    now: () => '2026-11-28T08:00:00+09:00',
  };
}

test('동기화는 인원과 시각만 저장하고 80% 이상이면 리마인드를 요청한다', async () => {
  const deps = fakeSyncDeps({ events: [makeEvent(withCap('80명'), linked())], count: 70 });
  expect(await syncRegistrations(deps)).toEqual({ synced: 1, remindersRequested: 1, failed: 0 });
  expect(Object.keys(deps.saved[0].patch)).toEqual(['ticketa']);
  expect(deps.saved[0].patch.ticketa).toEqual({
    eventId: 't1',
    registeredCount: 70,
    syncedAt: '2026-11-28T08:00:00+09:00',
  });
  expect(deps.requested).toEqual(['e1']);
});

test('연결되지 않았거나 끝난 행사는 건너뛴다', async () => {
  const deps = fakeSyncDeps({
    events: [makeEvent({}, {}), makeEvent({}, { ...linked(), status: 'done' })],
    count: 5,
  });
  expect(await syncRegistrations(deps)).toEqual({ synced: 0, remindersRequested: 0, failed: 0 });
  expect(deps.countActiveTickets).not.toHaveBeenCalled();
});

test('리마인드 글이 이미 있거나 정원을 모르면 요청하지 않는다', async () => {
  const a = fakeSyncDeps({
    events: [makeEvent(withCap('80'), linked())],
    count: 80,
    hasReminder: true,
  });
  expect((await syncRegistrations(a)).remindersRequested).toBe(0);
  const b = fakeSyncDeps({ events: [makeEvent(withCap('약 80~100명'), linked())], count: 80 });
  expect((await syncRegistrations(b)).remindersRequested).toBe(0);
});

test('한 행사가 실패해도 나머지는 계속하고 로그에는 id만 남긴다', async () => {
  const err = vi.spyOn(console, 'error').mockImplementation(() => {});
  const deps = fakeSyncDeps({
    events: [makeEvent({}, { id: 'bad', ...linked() }), makeEvent({}, { id: 'ok', ...linked() })],
  });
  deps.countActiveTickets.mockRejectedValueOnce(new Error('홍길동 010-1234-5678'));
  expect(await syncRegistrations(deps)).toEqual({ synced: 1, remindersRequested: 0, failed: 1 });
  expect(JSON.stringify(err.mock.calls)).not.toContain('010');
  err.mockRestore();
});

test('리마인드 요청이 실패해도 인원 저장은 남는다', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const deps = fakeSyncDeps({
    events: [makeEvent(withCap('10'), linked())],
    count: 9,
    failReminder: true,
  });
  expect(await syncRegistrations(deps)).toEqual({ synced: 1, remindersRequested: 0, failed: 1 });
  expect(deps.saved).toHaveLength(1);
});

test('공개 확정되지 않은 정원으로는 리마인드를 요청하지 않지만 인원은 동기화한다', async () => {
  const deps = fakeSyncDeps({ events: [makeEvent(withCap('80명', false), linked())], count: 80 });
  expect(await syncRegistrations(deps)).toEqual({ synced: 1, remindersRequested: 0, failed: 0 });
  expect(deps.saved).toHaveLength(1);
});

test('syncOneEvent는 연결된 행사 하나만 다시 세고, 기준을 넘으면 리마인드를 요청한다', async () => {
  const deps = {
    ...fakeSyncDeps({ events: [], count: 70 }),
    findEventByTicketaId: async (id: string) =>
      id === 't1' ? makeEvent(withCap('80명'), linked()) : null,
  };
  expect(await syncOneEvent(deps, 't1')).toBe('reminder-requested');
  expect(deps.saved).toHaveLength(1);
  expect(await syncOneEvent(deps, 'zzz')).toBe('not-linked');
  expect(deps.saved).toHaveLength(1);
});

test('syncOneEvent는 기준 아래면 synced다', async () => {
  const deps = {
    ...fakeSyncDeps({ events: [], count: 10 }),
    findEventByTicketaId: async () => makeEvent(withCap('80명'), linked()),
  };
  expect(await syncOneEvent(deps, 't1')).toBe('synced');
});
