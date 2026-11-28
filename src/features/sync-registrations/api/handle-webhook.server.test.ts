import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { handleWebhook, WEBHOOK_EVENT_ID_PATH } from './handle-webhook.server';

const event = makeEvent(
  { capacity: { value: '100명', confirmed: true } },
  { ticketa: { eventId: 't1', registeredCount: null, syncedAt: null } },
);

function setup(o: { count?: number; delivered?: string[]; linked?: boolean } = {}) {
  const delivered = new Set(o.delivered ?? []);
  const saved: unknown[] = [];
  const requested: string[] = [];
  const deps = {
    findEventByTicketaId: async (id: string) => (o.linked === false || id !== 't1' ? null : event),
    claimDelivery: vi.fn(async (id: string) => {
      if (delivered.has(id)) return false;
      delivered.add(id);
      return true;
    }),
    countActiveTickets: vi.fn(async () => o.count ?? 10),
    savePatch: async (_id: string, patch: unknown) => void saved.push(patch),
    hasReminderPost: async () => false,
    requestReminder: async (id: string) => void requested.push(id),
    now: () => '2026-11-28T08:00:00+09:00',
  };
  return { deps, saved, requested };
}
const body = (data: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  type: 'ticket.status_changed',
  data,
  ...extra,
});

test('행사 id 경로는 한 곳에 있다', () => {
  expect(WEBHOOK_EVENT_ID_PATH).toEqual(['data', 'event_id']);
});

test('본문의 인원 수는 쓰지 않고 API로 센 값만 저장한다', async () => {
  const { deps, saved } = setup({ count: 7 });
  const out = await handleWebhook(
    { deliveryId: 'd1', body: body({ event_id: 't1', quantity: 999 }) },
    deps,
  );
  expect(out).toBe('synced');
  expect(saved).toEqual([
    { ticketa: { eventId: 't1', registeredCount: 7, syncedAt: '2026-11-28T08:00:00+09:00' } },
  ]);
});

test('같은 delivery id는 한 번만 처리한다', async () => {
  const { deps } = setup();
  const input = { deliveryId: 'd1', body: body({ event_id: 't1' }) };
  expect(await handleWebhook(input, deps)).toBe('synced');
  expect(await handleWebhook(input, deps)).toBe('duplicate');
  expect(deps.countActiveTickets).toHaveBeenCalledTimes(1);
});

test('연결되지 않은 행사는 아무것도 쓰지 않는다', async () => {
  const { deps, saved } = setup();
  expect(await handleWebhook({ deliveryId: 'd1', body: body({ event_id: 'other' }) }, deps)).toBe(
    'not-linked',
  );
  expect(deps.claimDelivery).not.toHaveBeenCalled();
  expect(saved).toEqual([]);
});

test('테스트 전송, 행사 id 없음, 배달 id 없음은 무시한다', async () => {
  const { deps } = setup();
  expect(
    await handleWebhook({ deliveryId: 'd1', body: body({ event_id: 't1' }, { test: true }) }, deps),
  ).toBe('test');
  expect(await handleWebhook({ deliveryId: 'd2', body: body({}) }, deps)).toBe('ignored');
  expect(await handleWebhook({ deliveryId: null, body: body({ event_id: 't1' }) }, deps)).toBe(
    'ignored',
  );
  expect(await handleWebhook({ deliveryId: 'a/b', body: body({ event_id: 't1' }) }, deps)).toBe(
    'ignored',
  );
  expect(deps.claimDelivery).not.toHaveBeenCalled();
});

test('정원 80%를 넘으면 리마인드를 한 번 요청한다', async () => {
  const { deps, requested } = setup({ count: 85 });
  expect(await handleWebhook({ deliveryId: 'd1', body: body({ event_id: 't1' }) }, deps)).toBe(
    'reminder-requested',
  );
  expect(requested).toEqual(['e1']);
});

test('처리 실패는 던지지 않고 failed를 돌려주며 본문 내용을 로그에 남기지 않는다', async () => {
  const { deps } = setup();
  deps.countActiveTickets.mockRejectedValue(new Error('홍길동 010-1234-5678'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const out = await handleWebhook(
    { deliveryId: 'd1', body: body({ event_id: 't1', name: '홍길동', phone: '010-1234-5678' }) },
    deps,
  );
  expect(out).toBe('failed');
  const logged = JSON.stringify(log.mock.calls);
  expect(logged).toContain('d1');
  expect(logged).not.toMatch(/홍길동|010/);
  log.mockRestore();
});
