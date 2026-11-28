import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const handleWebhook = vi.fn(async () => 'synced');
vi.mock('@/features/sync-registrations/api/handle-webhook.server', () => ({
  handleWebhook: (...a: unknown[]) => (handleWebhook as (...x: unknown[]) => unknown)(...a),
  webhookDeps: () => ({}),
}));

vi.mock('@/shared/lib/firebase/admin.server', () => ({ adminDb: () => ({}) }));

import { POST } from './route';

const SECRET = 's'.repeat(40);
const call = (secret: string, body: string, headers: Record<string, string> = {}) =>
  POST(
    new Request('http://x/api/webhooks/ticketa/' + secret, {
      method: 'POST',
      body,
      headers: { 'ticketaco-webhook-delivery-id': 'd1', ...headers },
    }),
    { params: Promise.resolve({ secret }) },
  );

beforeEach(() => {
  vi.stubEnv('TICKETA_WEBHOOK_SECRET', SECRET);
  vi.stubEnv('TICKETA_API_KEY', 'k');
  handleWebhook.mockClear();
});
afterEach(() => vi.unstubAllEnvs());

test('비밀값이 맞으면 200이고 처리기를 부른다', async () => {
  const res = await call(SECRET, JSON.stringify({ data: { event_id: 't1' } }));
  expect(res.status).toBe(200);
  expect(handleWebhook).toHaveBeenCalledTimes(1);
});

test('비밀값이 틀리거나 길이가 달라도 404다', async () => {
  expect((await call('x'.repeat(40), '{}')).status).toBe(404);
  expect((await call('short', '{}')).status).toBe(404);
  expect(handleWebhook).not.toHaveBeenCalled();
});

test('서버 비밀값이나 API 키가 없으면 404다', async () => {
  vi.stubEnv('TICKETA_WEBHOOK_SECRET', '');
  expect((await call(SECRET, '{}')).status).toBe(404);
  vi.stubEnv('TICKETA_WEBHOOK_SECRET', SECRET);
  vi.stubEnv('TICKETA_API_KEY', '');
  expect((await call(SECRET, '{}')).status).toBe(404);
});

test('64KB를 넘는 본문은 처리하지 않는다', async () => {
  const res = await call(SECRET, 'a'.repeat(64 * 1024 + 1));
  expect(res.status).toBe(413);
  expect(handleWebhook).not.toHaveBeenCalled();
});

test('깨진 JSON은 200으로 받고 처리하지 않는다', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const res = await call(SECRET, '{not json');
  expect(res.status).toBe(200);
  expect(handleWebhook).not.toHaveBeenCalled();
  log.mockRestore();
});
