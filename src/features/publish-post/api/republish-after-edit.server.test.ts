// 실패한 글을 고치고 다시 승인한 뒤 게시해도 같은 계정에 두 번 올라가지 않는지,
// 실제 전이(`transition`)와 인스타그램 클라이언트(가짜 Graph)로 확인한다.
import { expect, test } from 'vitest';
import { makePost, type PostContent, sampleContent, transition } from '@/entities/post';
import {
  type ChannelPublish,
  META_ALREADY_PUBLISHED_MESSAGE,
  META_STALE_PUBLISHED_MESSAGE,
} from '@/shared/lib/meta';
import { fakeGraph } from '@/shared/lib/meta/fake-graph.server';
import { createInstagramClient } from '@/shared/lib/meta/instagram.server';

const channel = (o: Partial<ChannelPublish>): ChannelPublish => ({
  state: 'failed',
  containerId: 'c9',
  mediaId: null,
  permalink: null,
  error: 'x',
  attemptedAt: null,
  stale: false,
  ...o,
});

const newContent = (): PostContent => {
  const c = sampleContent();
  c.instagram.caption = '고친 캡션';
  c.instagram.slides = c.instagram.slides.map((s, i) => ({ ...s, alt: `고친 대체 ${i}` }));
  return c;
};

/** 실패 → 고치기 → 다시 승인(자동 발행)한 뒤 인스타그램 채널을 게시한다. */
async function editReapproveAndPublish(failed: ChannelPublish, existingStatus?: string) {
  const post = makePost({
    status: 'failed',
    publishMode: 'auto',
    publish: { instagram: failed, threads: null, lockedUntil: null, lockedBy: null },
  });
  const edited = transition(post, { type: 'edit', content: newContent(), issues: [] });
  const approved = transition(edited, {
    type: 'approve',
    scheduledAt: '2026-12-03T03:00:00Z',
    publishMode: 'auto',
  });
  const fetch = fakeGraph({ existingStatus });
  const content = approved.content as PostContent;
  const result = await createInstagramClient({
    userId: 'ig1',
    token: 't',
    fetch,
    sleep: async () => {},
    log: () => {},
  }).publishCarousel({
    imageUrls: content.instagram.slides.map((_, i) => `https://a/${i}`),
    alts: content.instagram.slides.map((s) => s.alt),
    caption: content.instagram.caption,
    existing: approved.publish.instagram,
  });
  const created = fetch.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/media'));
  const published = fetch.calls.filter((c) => c.path.endsWith('media_publish'));
  return { result, created, published, fetch };
}

test('(a) 컨테이너가 PUBLISHED였던 채널은 고친 뒤에도 새 컨테이너를 만들지 않는다', async () => {
  const r = await editReapproveAndPublish(
    channel({ error: META_ALREADY_PUBLISHED_MESSAGE }),
    'PUBLISHED',
  );
  expect(r.created).toEqual([]);
  expect(r.published).toEqual([]);
  expect(r.result.error).toBe(META_STALE_PUBLISHED_MESSAGE);
});

test('(b) 주소 조회에서 실패한 채널(미디어 id 있음)은 고친 뒤에도 다시 올리지 않는다', async () => {
  const r = await editReapproveAndPublish(channel({ mediaId: 'm9' }));
  expect(r.fetch.calls).toEqual([]);
  expect(r.result).toMatchObject({ state: 'failed', mediaId: 'm9' });
});

test('(c) 게시 응답을 저장하기 전에 멈춘 채널(container)은 고친 뒤에도 다시 올리지 않는다', async () => {
  const r = await editReapproveAndPublish(
    channel({ state: 'container', error: null }),
    'PUBLISHED',
  );
  expect(r.created).toEqual([]);
  expect(r.published).toEqual([]);
});

test('예전 내용으로 준비만 된(FINISHED) 컨테이너는 버리고 고친 캡션·대체 텍스트로 새로 만든다', async () => {
  const r = await editReapproveAndPublish(channel({}), 'FINISHED');
  expect(r.created.map((c) => c.body?.alt_text ?? c.body?.caption)).toEqual([
    '고친 대체 0',
    '고친 대체 1',
    '고친 대체 2',
    '고친 캡션',
  ]);
  expect(r.published.map((c) => c.body?.creation_id)).toEqual(['carousel']);
  expect(r.result).toMatchObject({ state: 'published', stale: false });
});

test('Meta에 닿지 않은 채널은 고치면 비워지고 처음부터 새로 만든다', async () => {
  const r = await editReapproveAndPublish(channel({ containerId: null }));
  expect(r.created).toHaveLength(4);
  expect(r.fetch.calls.some((c) => c.path === '/v27.0/c9')).toBe(false);
});
