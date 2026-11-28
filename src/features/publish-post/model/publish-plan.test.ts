import { expect, test } from 'vitest';
import { makePost, type Post } from '@/entities/post';
import type { ChannelPublish } from '@/shared/lib/meta';
import { claimable, duePosts, finishPublish, ownsLock, planChannels } from './publish-plan';

const published = (channel: 'instagram' | 'threads'): ChannelPublish => ({
  state: 'published',
  containerId: 'c',
  mediaId: 'm',
  permalink:
    channel === 'instagram'
      ? 'https://www.instagram.com/p/abc/'
      : 'https://www.threads.com/@gdgbusan/post/abc',
  error: null,
  attemptedAt: null,
});
const failedChannel = (error = '실패 사유'): ChannelPublish => ({
  state: 'failed',
  containerId: 'c2',
  mediaId: null,
  permalink: null,
  error,
  attemptedAt: null,
});
const publish = (p: Partial<Post['publish']>): Post['publish'] => ({
  instagram: null,
  threads: null,
  lockedUntil: null,
  lockedBy: null,
  ...p,
});
const NOW = new Date('2026-12-03T03:00:00Z');

test('한 채널만 실패하면 성공한 채널은 다시 올리지 않는다', () => {
  const p = makePost({
    status: 'failed',
    publishMode: 'auto',
    publish: publish({ instagram: published('instagram'), threads: failedChannel() }),
  });
  expect(planChannels(p)).toEqual(['threads']);
  expect(planChannels(makePost())).toEqual(['instagram', 'threads']);
});

test('예약 시각 전이거나 직접 올리기인 글은 대상이 아니다', () => {
  const posts = [
    makePost({
      id: 'a',
      status: 'approved',
      publishMode: 'auto',
      scheduledAt: '2026-12-03T03:00:00Z',
    }),
    makePost({
      id: 'b',
      status: 'approved',
      publishMode: 'auto',
      scheduledAt: '2026-12-03T03:15:00Z',
    }),
    makePost({
      id: 'c',
      status: 'approved',
      publishMode: 'manual',
      scheduledAt: '2026-12-03T02:00:00Z',
    }),
    // 서울 시각으로 저장돼도 같은 순간으로 비교한다.
    makePost({
      id: 'd',
      status: 'approved',
      publishMode: 'auto',
      scheduledAt: '2026-12-03T11:59:00+09:00',
    }),
    makePost({
      id: 'e',
      status: 'failed',
      publishMode: 'auto',
      scheduledAt: '2026-12-03T02:00:00Z',
    }),
    makePost({ id: 'f', status: 'approved', publishMode: 'auto', scheduledAt: null }),
    makePost({
      id: 'g',
      status: 'approved',
      publishMode: 'auto',
      scheduledAt: '2026-12-03T02:00:00Z',
      publish: publish({ instagram: published('instagram'), threads: published('threads') }),
    }),
  ];
  // g는 두 채널을 마쳤지만 마무리 전에 멈춘 글이라 마무리만 하도록 고른다.
  expect(duePosts(posts, NOW).map((p) => p.id)).toEqual(['a', 'd', 'g']);
});

test('잠금이 살아 있으면 잡지 않고, 만료됐거나 없으면 잡는다', () => {
  const base = {
    status: 'approved',
    publishMode: 'auto',
    scheduledAt: '2026-12-03T02:00:00Z',
  } as const;
  expect(claimable(makePost(base), NOW)).toBe(true);
  expect(
    claimable(
      makePost({ ...base, publish: publish({ lockedUntil: '2026-12-03T03:05:00Z' }) }),
      NOW,
    ),
  ).toBe(false);
  expect(
    claimable(
      makePost({ ...base, publish: publish({ lockedUntil: '2026-12-03T02:59:00Z' }) }),
      NOW,
    ),
  ).toBe(true);
  // 그사이 운영진이 직접 올리기로 바꿨으면 잡지 않는다.
  expect(claimable(makePost({ ...base, publishMode: 'manual' }), NOW)).toBe(false);
});

test('두 채널이 모두 게시되면 게시 완료와 주소를 기록하고 잠금을 푼다', () => {
  const fresh = makePost({ status: 'approved', publishMode: 'auto' });
  const result = publish({ instagram: published('instagram'), threads: published('threads') });
  expect(finishPublish(fresh, result)).toEqual({
    status: 'posted',
    error: null,
    publishedUrls: {
      instagram: 'https://www.instagram.com/p/abc/',
      threads: 'https://www.threads.com/@gdgbusan/post/abc',
    },
    publish: { ...result, lockedUntil: null },
  });
});

test('하나라도 실패하면 실패로 바꾸고 채널별 사유를 남기며 성공한 채널 상태는 지킨다', () => {
  const fresh = makePost({ status: 'approved', publishMode: 'auto' });
  const result = publish({
    instagram: published('instagram'),
    threads: failedChannel('한도 초과'),
  });
  expect(finishPublish(fresh, result)).toEqual({
    status: 'failed',
    error: '스레드: 한도 초과',
    publish: { ...result, lockedUntil: null },
  });
  const both = publish({ instagram: failedChannel('가'), threads: failedChannel('나') });
  expect(finishPublish(fresh, both).error).toBe('인스타그램: 가 / 스레드: 나');
});

test('받은 주소가 게시물 주소 규칙에 맞지 않으면 실패로 남긴다', () => {
  const fresh = makePost({ status: 'approved', publishMode: 'auto' });
  const result = publish({
    instagram: { ...published('instagram'), permalink: 'https://www.instagram.com/gdgbusan/' },
    threads: published('threads'),
  });
  expect(finishPublish(fresh, result)).toMatchObject({
    status: 'failed',
    error: '인스타그램 게시물 주소가 올바르지 않습니다',
  });
});

test('작업 중에 운영진이 상태를 바꿨으면 채널 상태만 저장하고 글 상태는 건드리지 않는다', () => {
  const result = publish({ instagram: published('instagram'), threads: failedChannel() });
  expect(finishPublish(makePost({ status: 'draft' }), result)).toEqual({
    publish: { ...result, lockedUntil: null },
  });
});

test('직접 올리기로 바뀐 글은 채널 상태만 저장하고 게시 완료로 바꾸지 않는다', () => {
  const result = publish({ instagram: published('instagram'), threads: published('threads') });
  expect(finishPublish(makePost({ status: 'approved', publishMode: 'manual' }), result)).toEqual({
    publish: { ...result, lockedUntil: null, lockedBy: null },
  });
});

test('잠금을 가진 실행만, 잠금이 살아 있고 글이 여전히 자동 발행 승인일 때만 쓸 수 있다', () => {
  const base = {
    status: 'approved',
    publishMode: 'auto',
    publish: publish({ lockedBy: 'run-a', lockedUntil: '2026-12-03T03:30:00Z' }),
  } as const;
  expect(ownsLock(makePost(base), 'run-a', NOW)).toBe(true);
  expect(ownsLock(makePost(base), 'run-b', NOW)).toBe(false);
  expect(ownsLock(makePost(base), 'run-a', new Date('2026-12-03T03:31:00Z'))).toBe(false);
  expect(ownsLock(makePost({ ...base, publishMode: 'manual' }), 'run-a', NOW)).toBe(false);
  expect(ownsLock(makePost({ ...base, status: 'draft' }), 'run-a', NOW)).toBe(false);
});
