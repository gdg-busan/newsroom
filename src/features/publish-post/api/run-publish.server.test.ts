import { expect, test, vi } from 'vitest';
import { type Event, makeEvent } from '@/entities/event';
import { makePost, type Post, photoRefsOf, samplePhotoContent } from '@/entities/post';
import type { ChannelPublish, MetaPlatform } from '@/shared/lib/meta';
import { PublishAbortError } from '@/shared/lib/meta/graph.server';
import type { MetaAccount, MetaConnection } from '@/shared/lib/meta/tokens.server';
import { claimable, finishPublish, ownsLock, PUBLISH_LOCK_MS } from '../model/publish-plan';
import { type PublishDeps, runPublish } from './run-publish.server';

const NOW = new Date('2026-12-03T03:00:00Z');
const account = (o: Partial<MetaAccount> = {}): MetaAccount => ({
  userId: 'u1',
  username: 'gdgbusan',
  token: 'secret-token',
  expiresAt: '2027-01-01T00:00:00Z',
  refreshedAt: '2026-11-01T00:00:00Z',
  refreshFailedAt: null,
  ...o,
});
const done = (permalink: string): ChannelPublish => ({
  state: 'published',
  containerId: 'c',
  mediaId: 'm',
  permalink,
  error: null,
  stale: false,
  attemptedAt: null,
});
const IG_URL = 'https://www.instagram.com/p/abc/';
const TH_URL = 'https://www.threads.com/@gdgbusan/post/abc';
const fail = (error: string): ChannelPublish => ({
  ...done(''),
  state: 'failed',
  permalink: null,
  mediaId: null,
  error,
});
const due = (o: Partial<Post> = {}) =>
  makePost({ status: 'approved', publishMode: 'auto', scheduledAt: '2026-12-03T02:00:00Z', ...o });

function setup(o: {
  posts: Post[];
  connection?: MetaConnection;
  events?: Event[];
  baseUrl?: string;
  invalid?: number;
  clock?: () => Date;
  ig?: (call: { existing: ChannelPublish | null }) => Promise<ChannelPublish>;
  th?: (call: { existing: ChannelPublish | null }) => Promise<ChannelPublish>;
  deletePhotos?: PublishDeps['deletePhotos'];
}) {
  const store = new Map(o.posts.map((p) => [p.id, structuredClone(p)]));
  const progress: [string, MetaPlatform, ChannelPublish['state']][] = [];
  const claims: { id: string; runId: string; at: string }[] = [];
  const igCalls: Parameters<ReturnType<PublishDeps['instagram']>['publishCarousel']>[0][] = [];
  const thCalls: Parameters<ReturnType<PublishDeps['threads']>['publishText']>[0][] = [];
  const logs: unknown[] = [];
  let runs = 0;
  const deletePhotos = vi.fn(o.deletePhotos ?? (async () => {}));
  const assertOwned = (id: string, runId: string, at: Date) => {
    const p = store.get(id);
    if (!p || !ownsLock(p, runId, at)) throw new PublishAbortError();
    return p;
  };
  const deps: PublishDeps = {
    repo: {
      listCandidates: async () => ({
        posts: [...store.values()].map((p) => structuredClone(p)),
        invalid: o.invalid ?? 0,
      }),
      claim: async (id, runId, at) => {
        claims.push({ id, runId, at: at.toISOString() });
        const p = store.get(id);
        if (!p || !claimable(p, at)) return null;
        p.publish.lockedUntil = new Date(at.getTime() + PUBLISH_LOCK_MS).toISOString();
        p.publish.lockedBy = runId;
        return structuredClone(p);
      },
      assertOwned: async (id, runId, at) => void assertOwned(id, runId, at),
      saveChannel: async (id, runId, channel, state, at) => {
        const p = assertOwned(id, runId, at);
        progress.push([id, channel, state.state]);
        p.publish[channel] = state;
      },
      finish: async (id, runId) => {
        const p = store.get(id);
        if (!p || p.publish.lockedBy !== runId) return 'skipped';
        const patch = finishPublish(p);
        Object.assign(p, patch);
        p.publish.lockedUntil = null;
        p.publish.lockedBy = null;
        return patch.status === 'posted'
          ? 'posted'
          : patch.status === 'failed'
            ? 'failed'
            : 'skipped';
      },
      loadEvent: async (id) => o.events?.find((e) => e.id === id) ?? null,
      loadConnection: async () =>
        o.connection ?? {
          instagram: account({ userId: 'ig1' }),
          threads: account({ userId: 'th1' }),
        },
    },
    // 실제 클라이언트처럼 Graph에 쓰기 전에 checkpoint를 부른다.
    instagram: () => ({
      publishCarousel: async (call) => {
        igCalls.push(call);
        await call.checkpoint?.();
        const r = await (o.ig?.(call) ?? Promise.resolve(done(IG_URL)));
        await call.onProgress?.(r);
        return r;
      },
    }),
    threads: () => ({
      publishText: async (call) => {
        thCalls.push(call);
        await call.checkpoint?.();
        const r = await (o.th?.(call) ?? Promise.resolve(done(TH_URL)));
        await call.onProgress?.(r);
        return r;
      },
    }),
    cardUrl: (id, slide) => `https://newsroom.test/api/cards/${id}/${slide}?sig=s`,
    appBaseUrl: () => o.baseUrl ?? 'https://newsroom.test',
    log: (e) => void logs.push(e),
    clock: o.clock ?? (() => NOW),
    newRunId: () => `run-${++runs}`,
    deletePhotos,
  };
  return { deps, store, progress, claims, igCalls, thCalls, logs, deletePhotos };
}

test('예약 시각이 지난 글을 두 채널에 올리고 게시 완료와 주소를 기록한다', async () => {
  const event = makeEvent({ signupUrl: { value: 'https://example.com/signup', confirmed: true } });
  const t = setup({ posts: [due({ eventId: event.id })], events: [event] });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 1, failed: 0 });
  const post = t.store.get('p1');
  expect(post).toMatchObject({
    status: 'posted',
    publishedUrls: { instagram: IG_URL, threads: TH_URL },
    publish: { lockedUntil: null, lockedBy: null },
  });
  expect(t.igCalls[0]).toMatchObject({
    imageUrls: [0, 1, 2].map((i) => `https://newsroom.test/api/cards/p1/${i}?sig=s`),
    alts: post?.content?.instagram.slides.map((s) => s.alt),
    caption: '캡션',
    existing: null,
  });
  expect(t.thCalls[0]).toMatchObject({ text: '스레드 글', link: 'https://example.com/signup' });
  expect(t.progress).toEqual([
    ['p1', 'instagram', 'published'],
    ['p1', 'threads', 'published'],
  ]);
});

test('기술 소식 글은 첫 출처를 링크로 붙인다', async () => {
  const t = setup({
    posts: [
      due({
        kind: 'news',
        eventId: null,
        stage: null,
        sources: ['https://blog.google/a', 'https://b'],
      }),
    ],
  });
  await runPublish(t.deps, NOW);
  expect(t.thCalls[0].link).toBe('https://blog.google/a');
});

test('한 채널만 실패하면 실패로 바꾸고, 다시 시도하면 실패한 채널만 저장된 상태부터 올린다', async () => {
  const t = setup({ posts: [due()], th: async () => fail('스레드 오류') });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 0, failed: 1 });
  expect(t.store.get('p1')).toMatchObject({
    status: 'failed',
    error: '스레드: 스레드 오류',
    publish: { instagram: { state: 'published', permalink: IG_URL }, threads: { state: 'failed' } },
  });

  // 운영진이 「다시 시도」를 누른 상태
  const p = t.store.get('p1') as Post;
  p.status = 'approved';
  const retry = setup({ posts: [p] });
  expect(await runPublish(retry.deps, NOW)).toEqual({ published: 1, failed: 0 });
  expect(retry.igCalls).toEqual([]);
  expect(retry.thCalls[0].existing).toMatchObject({ state: 'failed', containerId: 'c' });
  expect(retry.store.get('p1')?.status).toBe('posted');
});

test('다른 실행이 잡고 있는 글은 건너뛴다', async () => {
  let release: () => void = () => {};
  const t = setup({
    posts: [due()],
    ig: () => new Promise((r) => (release = () => r(done(IG_URL)))),
  });
  const first = runPublish(t.deps, NOW);
  await vi.waitFor(() => expect(t.igCalls).toHaveLength(1));
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 0, failed: 0 });
  release();
  expect(await first).toEqual({ published: 1, failed: 0 });
  expect(t.igCalls).toHaveLength(1);
});

test('토큰이 없거나 만료됐으면 Meta를 부르지 않고 실패로 남긴다', async () => {
  for (const connection of [
    { instagram: null, threads: account() },
    { instagram: account({ expiresAt: '2026-12-03T02:59:00Z' }), threads: account() },
  ]) {
    const t = setup({ posts: [due()], connection });
    expect(await runPublish(t.deps, NOW)).toEqual({ published: 0, failed: 1 });
    expect(t.igCalls).toEqual([]);
    expect(t.store.get('p1')?.error).toContain(
      '인스타그램: Meta 연결이 만료됐습니다. 개발 담당에게 알려 주세요.',
    );
  }
});

test('만료 없는(null) 인스타그램 연결은 게시 전 만료 판정에서 막히지 않는다', async () => {
  const t = setup({
    posts: [due()],
    connection: { instagram: account({ expiresAt: null }), threads: account() },
  });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 1, failed: 0 });
});

test('APP_BASE_URL이 https가 아니면 인스타그램을 부르지 않고 이유를 남긴다', async () => {
  const t = setup({ posts: [due()], baseUrl: 'http://localhost:3000' });
  await runPublish(t.deps, NOW);
  expect(t.igCalls).toEqual([]);
  expect(t.store.get('p1')?.error).toContain('https');
  // 스레드는 카드 이미지가 필요 없어 그대로 올린다.
  expect(t.store.get('p1')?.publish.threads?.state).toBe('published');
});

test('대상이 아닌 글은 손대지 않고, 로그에는 글 id·채널·단계·코드만 남는다', async () => {
  const t = setup({
    posts: [due(), due({ id: 'p2', scheduledAt: '2026-12-03T04:00:00Z' })],
    ig: async () => fail('x'),
  });
  await runPublish(t.deps, NOW);
  expect(t.store.get('p2')?.status).toBe('approved');
  expect(JSON.stringify(t.logs)).not.toMatch(/secret-token|캡션|스레드 글/);
});

test('두 채널을 다 올리고 마무리 전에 멈춘 글은 Graph를 부르지 않고 마무리만 한다', async () => {
  const t = setup({
    posts: [
      due({
        publish: {
          instagram: done(IG_URL),
          threads: done(TH_URL),
          lockedUntil: '2026-12-03T02:40:00Z',
          lockedBy: 'old-run',
        },
      }),
    ],
  });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 1, failed: 0 });
  expect(t.igCalls).toEqual([]);
  expect(t.thCalls).toEqual([]);
  expect(t.store.get('p1')).toMatchObject({
    status: 'posted',
    publishedUrls: { instagram: IG_URL, threads: TH_URL },
  });
});

test('잠금은 그 글을 잡는 순간의 시각으로 잡는다', async () => {
  const times = [NOW, new Date('2026-12-03T03:20:00Z'), new Date('2026-12-03T03:40:00Z')];
  let i = 0;
  const t = setup({
    posts: [due({ id: 'p1' }), due({ id: 'p2' })],
    clock: () => times[Math.min(i++, times.length - 1)],
  });
  await runPublish(t.deps, NOW);
  const second = t.claims.find((c) => c.id === 'p2');
  expect(second && Date.parse(second.at)).toBeGreaterThan(NOW.getTime());
});

test('잠금을 잃거나 직접 올리기로 바뀌면 그 글의 처리를 멈추고 아무것도 쓰지 않는다', async () => {
  const t = setup({
    posts: [due()],
    ig: async () => {
      // 인스타그램을 올리는 사이 운영진이 직접 올리기로 바꿨다.
      const p = t.store.get('p1') as Post;
      p.publishMode = 'manual';
      return done(IG_URL);
    },
  });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 0, failed: 0 });
  expect(t.thCalls).toEqual([]);
  expect(t.progress).toEqual([]);
  expect(t.store.get('p1')).toMatchObject({ status: 'approved', publishMode: 'manual' });
  expect(t.logs).toContainEqual(expect.objectContaining({ postId: 'p1', step: 'aborted' }));
});

test('형식이 맞지 않는 글은 건너뛰고 실패로 센다', async () => {
  const t = setup({ posts: [due()], invalid: 1 });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 1, failed: 1 });
});

test.each([3, 5, 15])(
  '%i일 뒤 예약은 예정일 전에는 대기하고 지연된 회차에서 한 번 게시한다',
  async (days) => {
    const scheduled = new Date(NOW);
    scheduled.setUTCDate(scheduled.getUTCDate() + days);
    const delayed = new Date(scheduled.getTime() + 5 * 60 * 1000);
    const t = setup({
      posts: [due({ scheduledAt: scheduled.toISOString() })],
      clock: () => delayed,
    });
    expect(await runPublish(t.deps, NOW)).toEqual({ published: 0, failed: 0 });
    expect(await runPublish(t.deps, delayed)).toEqual({ published: 1, failed: 0 });
    expect(await runPublish(t.deps, delayed)).toEqual({ published: 0, failed: 0 });
    expect(t.igCalls).toHaveLength(1);
    expect(t.thCalls).toHaveLength(1);
  },
);

test('사진 글이 게시 완료되면 그 글의 사진을 한 번 지우고, 실패하면 지우지 않는다', async () => {
  const content = samplePhotoContent();
  const t = setup({ posts: [due({ content })] });
  await runPublish(t.deps, NOW);
  expect(t.deletePhotos).toHaveBeenCalledOnce();
  expect(t.deletePhotos).toHaveBeenCalledWith(photoRefsOf(content));

  const failed = setup({ posts: [due({ content })], th: async () => fail('스레드 오류') });
  await runPublish(failed.deps, NOW);
  expect(failed.store.get('p1')?.status).toBe('failed');
  expect(failed.deletePhotos).not.toHaveBeenCalled();
});

test('사진 지우기가 실패해도 게시 결과는 게시 완료이고 글 id와 오류 이름만 남긴다', async () => {
  const t = setup({
    posts: [due({ content: samplePhotoContent() })],
    deletePhotos: async () => {
      throw new TypeError('비밀 경로 포함 메시지');
    },
  });
  expect(await runPublish(t.deps, NOW)).toEqual({ published: 1, failed: 0 });
  expect(t.store.get('p1')?.status).toBe('posted');
  expect(t.logs).toContainEqual({ postId: 'p1', step: 'deletePhotos', code: 'TypeError' });
  expect(JSON.stringify(t.logs)).not.toContain('비밀');
});

test('사진이 없는 글은 사진 지우기를 부르지 않는다', async () => {
  const t = setup({ posts: [due()] });
  await runPublish(t.deps, NOW);
  expect(t.deletePhotos).not.toHaveBeenCalled();
});
