import { expect, test, vi } from 'vitest';
import { createTicketaClient, TicketaError } from './client.server';

type Call = { url: string; headers: Record<string, string> };
function fakeFetch(responses: (object | { status: number; headers?: Record<string, string> })[]) {
  const calls: Call[] = [];
  const fn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), headers: (init?.headers ?? {}) as Record<string, string> });
    const r = responses[calls.length - 1] as { status?: number; headers?: Record<string, string> };
    if (typeof r.status === 'number')
      return new Response('{}', { status: r.status, headers: r.headers });
    return Response.json(r);
  });
  return Object.assign(fn as unknown as typeof fetch, { calls });
}

test('취소되지 않은 티켓만 페이지를 넘겨 가며 센다', async () => {
  const fetch = fakeFetch([
    { data: [{ status: 'paid' }, { status: 'canceled' }], has_more: true, next_cursor: 'c1' },
    { data: [{ status: 'used' }], has_more: false },
  ]);
  expect(await createTicketaClient({ apiKey: 'k', fetch }).countActiveTickets('e1')).toBe(2);
  expect(fetch.calls[0].url).toContain('https://api.ticketa.co/v1/events/e1/tickets');
  expect(fetch.calls[1].url).toContain('cursor=c1');
  expect(fetch.calls[0].headers.Authorization).toBe('Bearer k');
});

test('행사 목록을 끝까지 넘기며 id·제목·시작 시각만 돌려준다', async () => {
  const fetch = fakeFetch([
    {
      data: [{ id: 'a', title: 'A', start_at: '2026-01-01T00:00:00Z', status: 'public' }],
      has_more: true,
      next_cursor: 'n',
    },
    { data: [{ id: 'b', title: 'B', start_at: '2026-02-01T00:00:00Z' }], has_more: false },
  ]);
  expect(await createTicketaClient({ apiKey: 'k', fetch }).listEvents()).toEqual([
    { id: 'a', title: 'A', startAt: '2026-01-01T00:00:00Z' },
    { id: 'b', title: 'B', startAt: '2026-02-01T00:00:00Z' },
  ]);
});

test('429면 Retry-After만큼 기다렸다 한 번 다시 시도한다', async () => {
  const sleep = vi.fn(async () => {});
  const fetch = fakeFetch([
    { status: 429, headers: { 'Retry-After': '3' } },
    { data: [{ status: 'paid' }], has_more: false },
  ]);
  expect(await createTicketaClient({ apiKey: 'k', fetch, sleep }).countActiveTickets('e')).toBe(1);
  expect(sleep).toHaveBeenCalledWith(3000);
});

test('다시 시도해도 실패하거나 그 밖의 오류면 TicketaError(status)', async () => {
  const sleep = async () => {};
  const f1 = fakeFetch([{ status: 429 }, { status: 429 }]);
  await expect(
    createTicketaClient({ apiKey: 'k', fetch: f1, sleep }).countActiveTickets('e'),
  ).rejects.toMatchObject({ status: 429 });
  const f2 = fakeFetch([{ status: 410 }]);
  const err = await createTicketaClient({ apiKey: 'k', fetch: f2 })
    .countActiveTickets('e')
    .catch((e) => e);
  expect(err).toBeInstanceOf(TicketaError);
  expect(err.status).toBe(410);
});

test('같은 next_cursor가 반복되면 TicketaError로 멈춘다', async () => {
  const page = { data: [{ status: 'paid' }], has_more: true, next_cursor: 'same' };
  const fetch = fakeFetch([page, page, page, page]);
  await expect(
    createTicketaClient({ apiKey: 'k', fetch }).countActiveTickets('e'),
  ).rejects.toBeInstanceOf(TicketaError);
  expect(fetch.calls.length).toBeLessThanOrEqual(3);
});

test('페이지가 200개를 넘으면 멈춘다', async () => {
  const fetch = vi.fn(async (url: string | URL | Request) => {
    const n = Number(new URL(String(url)).searchParams.get('cursor')?.slice(1) ?? 0);
    return Response.json({ data: [], has_more: true, next_cursor: `c${n + 1}` });
  }) as unknown as typeof globalThis.fetch;
  await expect(createTicketaClient({ apiKey: 'k', fetch }).listEvents()).rejects.toBeInstanceOf(
    TicketaError,
  );
  expect((fetch as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBe(200);
});

test('Retry-After는 최대 60초까지만 기다린다', async () => {
  const sleep = vi.fn(async () => {});
  const fetch = fakeFetch([
    { status: 429, headers: { 'Retry-After': '3600' } },
    { data: [], has_more: false },
  ]);
  await createTicketaClient({ apiKey: 'k', fetch, sleep }).countActiveTickets('e');
  expect(sleep).toHaveBeenCalledWith(60_000);
});

test('마감 시각이 지나면 응답 없는 요청을 끊는다', async () => {
  const hanging = vi.fn(
    (_url: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
      ),
  ) as unknown as typeof fetch;
  const client = createTicketaClient({ apiKey: 'k', fetch: hanging, deadline: Date.now() + 30 });
  await expect(client.countActiveTickets('e1')).rejects.toThrow();
});

test('Retry-After 대기가 마감을 넘기면 기다리지 않고 실패한다', async () => {
  const sleep = vi.fn(async () => {});
  const fetch = fakeFetch([{ status: 429, headers: { 'Retry-After': '30' } }]);
  const client = createTicketaClient({ apiKey: 'k', fetch, sleep, deadline: Date.now() + 5000 });
  await expect(client.countActiveTickets('e1')).rejects.toBeInstanceOf(TicketaError);
  expect(sleep).not.toHaveBeenCalled();
});
