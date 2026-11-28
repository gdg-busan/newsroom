import { expect, test } from 'vitest';
import { fakeGraph } from './fake-graph.server';
import type { ChannelPublish } from './model';
import { createThreadsClient } from './threads.server';

const client = (fetch: typeof globalThis.fetch, sleeps: number[] = []) =>
  createThreadsClient({
    userId: 'th1',
    token: 't',
    fetch,
    sleep: async (ms) => void sleeps.push(ms),
    log: () => {},
  });
const saved = (state: Partial<ChannelPublish>): ChannelPublish => ({
  state: 'container',
  containerId: 'c9',
  mediaId: null,
  permalink: null,
  error: null,
  attemptedAt: null,
  stale: false,
  ...state,
});

test('글과 링크 카드로 컨테이너를 만들고 30초 뒤 게시한 다음 주소를 조회한다', async () => {
  const fetch = fakeGraph();
  const sleeps: number[] = [];
  const r = await client(fetch, sleeps).publishText({
    text: '스레드 글',
    link: 'https://example.com/signup',
    existing: null,
  });
  expect(fetch.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
    'POST /v1.0/th1/threads',
    'GET /v1.0/c1',
    'POST /v1.0/th1/threads_publish',
    'GET /v1.0/m1',
  ]);
  expect(fetch.calls.every((c) => c.host === 'graph.threads.com')).toBe(true);
  expect(fetch.calls[0].body).toMatchObject({
    media_type: 'TEXT',
    text: '스레드 글',
    link_attachment: 'https://example.com/signup',
    access_token: 't',
  });
  expect(fetch.calls[2].body?.creation_id).toBe('c1');
  expect(sleeps).toEqual([30_000]);
  expect(r).toMatchObject({
    state: 'published',
    permalink: 'https://www.threads.com/@gdgbusan/post/abc',
  });
});

test('링크가 없으면 link_attachment를 보내지 않는다', async () => {
  const fetch = fakeGraph();
  await client(fetch).publishText({ text: '글', link: null, existing: null });
  expect(fetch.calls[0].body).not.toHaveProperty('link_attachment');
});

test('저장된 상태에서 이어 간다: PUBLISHED는 다시 올리지 않고, FINISHED는 게시만, EXPIRED는 새로 만든다', async () => {
  const published = fakeGraph({ existingStatus: 'PUBLISHED' });
  expect(
    (await client(published).publishText({ text: '글', link: null, existing: saved({}) })).state,
  ).toBe('failed');
  expect(published.calls.some((c) => c.method === 'POST')).toBe(false);

  const finished = fakeGraph({ existingStatus: 'FINISHED' });
  await client(finished).publishText({ text: '글', link: null, existing: saved({}) });
  expect(finished.calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual([
    '/v1.0/th1/threads_publish',
  ]);

  const expired = fakeGraph({ existingStatus: 'EXPIRED' });
  await client(expired).publishText({ text: '글', link: null, existing: saved({}) });
  expect(expired.calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual([
    '/v1.0/th1/threads',
    '/v1.0/th1/threads_publish',
  ]);

  const withMedia = fakeGraph();
  await client(withMedia).publishText({
    text: '글',
    link: null,
    existing: saved({ mediaId: 'm9' }),
  });
  expect(withMedia.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /v1.0/m9']);
});

test('게시 단계가 실패하면 컨테이너 id를 남겨 다음 시도가 이어 가게 한다', async () => {
  const fetch = fakeGraph({
    failOn: { 'POST /v1.0/th1/threads_publish': { status: 500, code: 2 } },
  });
  const r = await client(fetch).publishText({ text: '글', link: null, existing: null });
  expect(r).toMatchObject({ state: 'failed', containerId: 'c1', mediaId: null });
  expect(r.error).toContain('오류 2');
});
