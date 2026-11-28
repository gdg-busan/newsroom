import { expect, test } from 'vitest';
import { fakeGraph, type GraphCall } from './fake-graph.server';
import { createInstagramClient } from './instagram.server';
import { type ChannelPublish, META_STALE_PUBLISHED_MESSAGE } from './model';

const sleep = async () => {};
const client = (fetch: typeof globalThis.fetch, sleeps: number[] = []) =>
  createInstagramClient({
    userId: 'ig1',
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
const posts = (calls: GraphCall[]) => calls.filter((c) => c.method === 'POST');

test('캐러셀은 자식마다 대체 텍스트를 보내고 캡션은 캐러셀 컨테이너에만 넣는다', async () => {
  const fetch = fakeGraph({ statusCodes: ['IN_PROGRESS', 'FINISHED'] });
  const ig = createInstagramClient({ userId: 'ig1', token: 't', fetch, sleep, log: () => {} });
  const r = await ig.publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2', 'https://a/3'],
    alts: ['일', '이', '삼'],
    caption: '캡션',
    existing: null,
  });
  const children = fetch.calls.filter((c) => c.body?.is_carousel_item === 'true');
  expect(children.map((c) => c.body?.alt_text)).toEqual(['일', '이', '삼']);
  expect(children.map((c) => c.body?.image_url)).toEqual([
    'https://a/1',
    'https://a/2',
    'https://a/3',
  ]);
  expect(children.every((c) => c.body?.caption === undefined)).toBe(true);
  const carousel = fetch.calls.find((c) => c.body?.media_type === 'CAROUSEL');
  expect(carousel?.body).toMatchObject({ caption: '캡션', children: 'c1,c2,c3' });
  expect(r.state).toBe('published');
  expect(r.permalink).toMatch(/^https:\/\/www\.instagram\.com\//);
});

test('요청 순서는 자식 → 캐러셀 → 상태 → 한도 → 게시 → 주소이고 모두 graph.instagram.com이다', async () => {
  const fetch = fakeGraph({ statusCodes: ['IN_PROGRESS', 'FINISHED'] });
  const sleeps: number[] = [];
  await client(fetch, sleeps).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '캡션',
    existing: null,
  });
  expect(fetch.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
    'POST /v27.0/ig1/media',
    'POST /v27.0/ig1/media',
    'POST /v27.0/ig1/media',
    'GET /v27.0/carousel',
    'GET /v27.0/carousel',
    'GET /v27.0/ig1/content_publishing_limit',
    'POST /v27.0/ig1/media_publish',
    'GET /v27.0/m1',
  ]);
  expect(fetch.calls.every((c) => c.host === 'graph.instagram.com')).toBe(true);
  expect(fetch.calls.find((c) => c.path.endsWith('media_publish'))?.body?.creation_id).toBe(
    'carousel',
  );
  // 상태는 1분 간격으로 본다.
  expect(sleeps).toEqual([60_000]);
});

test('단계마다 진행 상태를 넘겨 저장할 수 있게 한다', async () => {
  const progress: ChannelPublish[] = [];
  await client(fakeGraph()).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '',
    existing: null,
    onProgress: (s) => void progress.push(s),
  });
  expect(progress.map((s) => [s.state, s.containerId, s.mediaId])).toEqual([
    ['container', 'carousel', null],
    ['container', 'carousel', 'm1'],
    ['published', 'carousel', 'm1'],
  ]);
});

test('이미 게시된 컨테이너는 다시 만들지 않는다', async () => {
  const fetch = fakeGraph({ existingStatus: 'PUBLISHED' });
  const ig = createInstagramClient({ userId: 'ig1', token: 't', fetch, sleep, log: () => {} });
  await ig.publishCarousel({
    imageUrls: [],
    alts: [],
    caption: '',
    existing: {
      stale: false,
      state: 'container',
      containerId: 'c9',
      mediaId: 'm9',
      permalink: null,
      error: null,
      attemptedAt: null,
    },
  });
  expect(fetch.calls.some((c) => c.method === 'POST')).toBe(false);
});

test('게시 응답을 잃어 미디어 id가 없어도 PUBLISHED면 다시 올리지 않고 실패로 알린다', async () => {
  const fetch = fakeGraph({ existingStatus: 'PUBLISHED' });
  const r = await client(fetch).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '',
    existing: saved({}),
  });
  expect(posts(fetch.calls)).toEqual([]);
  expect(r).toMatchObject({ state: 'failed', containerId: 'c9' });
  expect(r.error).toContain('직접 올리기');
});

test('FINISHED 컨테이너는 게시만 한다', async () => {
  const fetch = fakeGraph({ existingStatus: 'FINISHED' });
  const r = await client(fetch).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '',
    existing: saved({ state: 'failed', error: '이전 실패' }),
  });
  expect(posts(fetch.calls).map((c) => c.path)).toEqual(['/v27.0/ig1/media_publish']);
  expect(r).toMatchObject({ state: 'published', containerId: 'c9', mediaId: 'm1', error: null });
});

test('IN_PROGRESS 컨테이너는 새로 만들지 않고 기다렸다가 게시한다', async () => {
  const fetch = fakeGraph({ existingStatus: 'IN_PROGRESS', statusCodes: ['FINISHED'] });
  // 저장된 c9는 계속 IN_PROGRESS라 다섯 번 본 뒤 실패로 남긴다. 컨테이너는 그대로 둔다.
  const r = await client(fetch).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '',
    existing: saved({}),
  });
  expect(posts(fetch.calls)).toEqual([]);
  expect(fetch.calls.filter((c) => c.path === '/v27.0/c9')).toHaveLength(6);
  expect(r).toMatchObject({ state: 'failed', containerId: 'c9' });
});

test('EXPIRED·ERROR 컨테이너는 새로 만든다', async () => {
  for (const existingStatus of ['EXPIRED', 'ERROR']) {
    const fetch = fakeGraph({ existingStatus });
    const r = await client(fetch).publishCarousel({
      imageUrls: ['https://a/1', 'https://a/2'],
      alts: ['일', '이'],
      caption: '캡션',
      existing: saved({ state: 'failed' }),
    });
    expect(posts(fetch.calls).map((c) => c.path)).toEqual([
      '/v27.0/ig1/media',
      '/v27.0/ig1/media',
      '/v27.0/ig1/media',
      '/v27.0/ig1/media_publish',
    ]);
    expect(r).toMatchObject({ state: 'published', containerId: 'carousel' });
  }
});

test('미디어 id가 남아 있으면 주소만 조회한다', async () => {
  const fetch = fakeGraph();
  const r = await client(fetch).publishCarousel({
    imageUrls: [],
    alts: [],
    caption: '',
    existing: saved({ state: 'failed', mediaId: 'm9' }),
  });
  expect(fetch.calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /v27.0/m9']);
  expect(r.state).toBe('published');
});

test('하루 게시 한도를 다 쓰면 게시하지 않고 사유를 남긴다', async () => {
  const fetch = fakeGraph({ quotaUsage: 50 });
  const r = await client(fetch).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '',
    existing: null,
  });
  expect(fetch.calls.some((c) => c.path.endsWith('media_publish'))).toBe(false);
  expect(r).toMatchObject({ state: 'failed', containerId: 'carousel' });
  expect(r.error).toContain('하루 게시 한도');
});

test('Graph 오류는 한국어 사유로 바꾸고 토큰·응답 본문은 로그에 남기지 않는다', async () => {
  const fetch = fakeGraph({
    failOn: { 'POST /v27.0/ig1/media': { status: 400, code: 9004, subcode: 2207052 } },
  });
  const logs: unknown[] = [];
  const r = await createInstagramClient({
    userId: 'ig1',
    token: 'secret-token',
    fetch,
    sleep,
    log: (e) => void logs.push(e),
  }).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '비밀 캡션',
    existing: null,
  });
  expect(r).toMatchObject({ state: 'failed', containerId: null });
  expect(r.error).toContain('카드 이미지를 가져오지 못했습니다');
  expect(logs).toEqual([{ step: 'create', status: 400, code: 9004, subcode: 2207052 }]);
  expect(JSON.stringify(logs)).not.toMatch(/secret-token|비밀 캡션|실패/);
});

test('잠금을 잃으면 Graph에 쓰기 전에 멈추고 실패 상태도 저장하지 않는다', async () => {
  const { PublishAbortError } = await import('./graph.server');
  // 컨테이너를 만들기 전
  const before = fakeGraph();
  const saves: ChannelPublish[] = [];
  await expect(
    client(before).publishCarousel({
      imageUrls: ['https://a/1', 'https://a/2'],
      alts: ['일', '이'],
      caption: '',
      existing: null,
      checkpoint: async () => {
        throw new PublishAbortError();
      },
      onProgress: (s) => void saves.push(s),
    }),
  ).rejects.toBeInstanceOf(PublishAbortError);
  expect(posts(before.calls)).toEqual([]);
  expect(saves).toEqual([]);

  // 게시 직전(컨테이너는 이미 저장됨)
  const fetch = fakeGraph();
  let n = 0;
  await expect(
    client(fetch).publishCarousel({
      imageUrls: ['https://a/1', 'https://a/2'],
      alts: ['일', '이'],
      caption: '',
      existing: null,
      checkpoint: async () => {
        n += 1;
        if (n === 2) throw new PublishAbortError();
      },
    }),
  ).rejects.toBeInstanceOf(PublishAbortError);
  expect(fetch.calls.some((c) => c.path.endsWith('media_publish'))).toBe(false);
});

test('캐러셀은 2~10장만 만들고, 벗어나면 Graph를 부르지 않고 사유를 남긴다', async () => {
  for (const n of [1, 11]) {
    const fetch = fakeGraph();
    const r = await client(fetch).publishCarousel({
      imageUrls: Array.from({ length: n }, (_, i) => `https://a/${i}`),
      alts: [],
      caption: '',
      existing: null,
    });
    expect(posts(fetch.calls)).toEqual([]);
    expect(r).toMatchObject({ state: 'failed' });
    expect(r.error).toContain('2~10장');
  }
});

test('예전 내용으로 Meta에 닿았을 수 있는 채널은 다시 올리지 않고 직접 확인을 안내한다', async () => {
  // 미디어 id가 있으면 Graph를 아예 부르지 않는다(주소를 추측하지 않는다).
  const withMedia = fakeGraph();
  const a = await client(withMedia).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['새1', '새2'],
    caption: '새 캡션',
    existing: saved({ state: 'failed', mediaId: 'm9', stale: true }),
  });
  expect(withMedia.calls).toEqual([]);
  expect(a).toMatchObject({ state: 'failed', mediaId: 'm9', stale: true, permalink: null });
  expect(a.error).toBe(META_STALE_PUBLISHED_MESSAGE);

  // 저장된 컨테이너가 PUBLISHED면 새 컨테이너를 만들지 않는다.
  const published = fakeGraph({ existingStatus: 'PUBLISHED' });
  const b = await client(published).publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['새1', '새2'],
    caption: '새 캡션',
    existing: saved({ stale: true }),
  });
  expect(posts(published.calls)).toEqual([]);
  expect(b).toMatchObject({ state: 'failed', containerId: 'c9', stale: true });
  expect(b.error).toBe(META_STALE_PUBLISHED_MESSAGE);
});

test('예전 내용의 FINISHED·IN_PROGRESS·EXPIRED 컨테이너는 버리고 지금 내용으로 새로 만든다', async () => {
  for (const existingStatus of ['FINISHED', 'IN_PROGRESS', 'EXPIRED', 'ERROR']) {
    const fetch = fakeGraph({ existingStatus });
    const r = await client(fetch).publishCarousel({
      imageUrls: ['https://a/1', 'https://a/2'],
      alts: ['새1', '새2'],
      caption: '새 캡션',
      existing: saved({ state: 'failed', stale: true }),
    });
    const created = posts(fetch.calls).filter((c) => c.path.endsWith('/media'));
    expect(created.map((c) => c.body?.alt_text ?? c.body?.caption)).toEqual([
      '새1',
      '새2',
      '새 캡션',
    ]);
    expect(fetch.calls.find((c) => c.path.endsWith('media_publish'))?.body?.creation_id).toBe(
      'carousel',
    );
    expect(r).toMatchObject({ state: 'published', containerId: 'carousel', stale: false });
  }
});
