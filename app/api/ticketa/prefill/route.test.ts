import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ verifyOperator: vi.fn(), fetch: vi.fn() }));
vi.mock('@/features/auth/api/verify-operator.server', () => {
  class OperatorError extends Error {
    constructor(
      readonly status: 401 | 403,
      message: string,
    ) {
      super(message);
    }
  }
  return { OperatorError, verifyOperator: mocks.verifyOperator };
});

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { POST } from './route';

const req = (body: unknown) =>
  POST(
    new Request('http://x.test', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const html = '<meta property="og:title" content="예시 행사 | 티켓타코">';
const page = (body = html, init?: ResponseInit) => new Response(body, { status: 200, ...init });

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  vi.stubGlobal('fetch', mocks.fetch);
});

test('토큰이 없으면 401이고 가져오지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(401, '로그인이 필요합니다'));
  expect((await req({ url: 'https://ticketa.co/event/x' })).status).toBe(401);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('티켓타코가 아닌 주소는 400이고 가져오지 않는다', async () => {
  expect((await req({ url: 'http://169.254.169.254/' })).status).toBe(400);
  expect((await req({})).status).toBe(400);
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('정상이면 제안을 돌려주고 canonicalUrl만 요청한다', async () => {
  mocks.fetch.mockResolvedValue(page());
  const res = await req({ url: 'https://ticketa.co/e/abc/l/PROMO?x=1' });
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    proposals: { name: '예시 행사', signupUrl: 'https://ticketa.co/event/abc' },
  });
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
  const [url, init] = mocks.fetch.mock.calls[0];
  expect(url).toBe('https://ticketa.co/event/abc');
  expect(init.redirect).toBe('manual');
  expect(init.headers['User-Agent']).toContain('GDG-Busan-Newsroom');
});

test('ticketa.co 안의 리다이렉트는 따르고 밖으로 나가는 것은 거부한다', async () => {
  mocks.fetch
    .mockResolvedValueOnce(
      new Response(null, { status: 302, headers: { location: '/event/abc/l/Z' } }),
    )
    .mockResolvedValueOnce(page());
  expect((await req({ url: 'https://ticketa.co/event/abc' })).status).toBe(200);
  expect(mocks.fetch.mock.calls[1][0]).toBe('https://ticketa.co/event/abc/l/Z');

  mocks.fetch.mockReset();
  mocks.fetch.mockResolvedValueOnce(
    new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/' } }),
  );
  expect((await req({ url: 'https://ticketa.co/event/abc' })).status).toBe(502);
  expect(mocks.fetch).toHaveBeenCalledTimes(1);
});

test('리다이렉트가 3번을 넘으면 502', async () => {
  mocks.fetch.mockImplementation(
    async () => new Response(null, { status: 302, headers: { location: '/event/abc' } }),
  );
  expect((await req({ url: 'https://ticketa.co/event/abc' })).status).toBe(502);
  expect(mocks.fetch).toHaveBeenCalledTimes(4);
});

test('본문이 2MB를 넘으면 502', async () => {
  mocks.fetch.mockResolvedValue(page('a'.repeat(2 * 1024 * 1024 + 10)));
  expect((await req({ url: 'https://ticketa.co/event/abc' })).status).toBe(502);
});

test('페이지를 못 불러오면 502', async () => {
  mocks.fetch.mockResolvedValue(new Response('no', { status: 404 }));
  expect((await req({ url: 'https://ticketa.co/event/abc' })).status).toBe(502);
});
