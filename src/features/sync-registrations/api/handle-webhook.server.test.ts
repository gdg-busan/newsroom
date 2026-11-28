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
    releaseDelivery: vi.fn(async (id: string) => void delivered.delete(id)),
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
  expect(await handleWebhook({ deliveryId: '', body: body({ event_id: 't1' }) }, deps)).toBe(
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
  expect(logged).toContain('t1');
  expect(logged).not.toMatch(/홍길동|010/);
  log.mockRestore();
});

test('처리에 실패하면 기록을 지워 같은 전달의 재전송을 다시 처리한다', async () => {
  const { deps, saved } = setup({ count: 5 });
  deps.countActiveTickets.mockRejectedValueOnce(new Error('x'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const input = { deliveryId: 'd1', body: body({ event_id: 't1' }) };
  expect(await handleWebhook(input, deps)).toBe('failed');
  expect(await handleWebhook(input, deps)).toBe('synced');
  expect(saved).toHaveLength(1);
  log.mockRestore();
});

test('전달 id는 모양과 상관없이 받고 문서 id로는 해시를 쓴다', async () => {
  const { deps } = setup();
  for (const id of ['a.b', 'a:b', 'a/b', '..', 'x'.repeat(128)]) {
    expect(await handleWebhook({ deliveryId: id, body: body({ event_id: 't1' }) }, deps)).toBe(
      'synced',
    );
  }
  for (const [key] of deps.claimDelivery.mock.calls) expect(key).toMatch(/^[0-9a-f]{64}$/);
  expect(
    await handleWebhook({ deliveryId: 'x'.repeat(129), body: body({ event_id: 't1' }) }, deps),
  ).toBe('ignored');
});

test('성공 로그에 전달 id(해시)·행사 id·결과가 남는다', async () => {
  const { deps } = setup();
  const log = vi.spyOn(console, 'log').mockImplementation(() => {});
  await handleWebhook({ deliveryId: 'd1', body: body({ event_id: 't1' }) }, deps);
  const line = String(log.mock.calls[0]?.[0]);
  expect(line).toMatch(/delivery=[0-9a-f]{16}/);
  expect(line).toContain('event=t1');
  expect(line).toContain('synced');
  log.mockRestore();
});
