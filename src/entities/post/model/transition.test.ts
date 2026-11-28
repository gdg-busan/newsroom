import { expect, test } from 'vitest';
import {
  isValidPostUrl,
  makePost,
  type PostAction,
  sampleContent,
  TransitionError,
  transition,
} from '..';

const approve = {
  type: 'approve',
  scheduledAt: '2026-12-03T03:00:00Z',
  publishMode: 'manual',
} as const;

test('검사 문제가 남은 글은 승인할 수 없다', () => {
  expect(() => transition(makePost({ status: 'draft', issues: ['날짜 불일치'] }), approve)).toThrow(
    TransitionError,
  );
});

test('문제가 없는 초안과 재확인 필요 글은 승인되고 예약과 발행 방식이 남는다', () => {
  for (const status of ['draft', 'needsRecheck'] as const) {
    const p = transition(makePost({ status }), approve);
    expect(p).toMatchObject({
      status: 'approved',
      scheduledAt: approve.scheduledAt,
      publishMode: 'manual',
    });
  }
  expect(() => transition(makePost({ status: 'rejected' }), approve)).toThrow(TransitionError);
});

test('승인 취소는 승인 글만 초안으로 되돌린다', () => {
  expect(transition(makePost({ status: 'approved' }), { type: 'unapprove' }).status).toBe('draft');
  expect(() => transition(makePost({ status: 'draft' }), { type: 'unapprove' })).toThrow(
    TransitionError,
  );
});

test('반려는 게시 완료·만드는 중이 아닐 때만 된다', () => {
  expect(transition(makePost({ status: 'approved' }), { type: 'reject' }).status).toBe('rejected');
  for (const status of ['posted', 'generating'] as const) {
    expect(() => transition(makePost({ status }), { type: 'reject' })).toThrow(TransitionError);
  }
});

test('승인한 글에 게시 URL을 남기면 게시 완료가 되고 예약 일시는 그대로다', () => {
  const p = transition(makePost({ status: 'approved', scheduledAt: '2026-12-03T03:00:00Z' }), {
    type: 'markPosted',
    urls: { instagram: 'https://www.instagram.com/p/abc/' },
  });
  expect(p).toMatchObject({
    status: 'posted',
    scheduledAt: '2026-12-03T03:00:00Z',
    publishedUrls: { instagram: 'https://www.instagram.com/p/abc/' },
  });
});

test('잘못된 게시 URL·빈 URL·승인 전 기록은 거부한다', () => {
  const approved = makePost({ status: 'approved' });
  expect(() =>
    transition(approved, { type: 'markPosted', urls: { threads: 'https://example.com' } }),
  ).toThrow(TransitionError);
  expect(() => transition(approved, { type: 'markPosted', urls: {} })).toThrow(TransitionError);
  expect(() =>
    transition(makePost({ status: 'draft' }), {
      type: 'markPosted',
      urls: { instagram: 'https://www.instagram.com/p/abc/' },
    }),
  ).toThrow(TransitionError);
});

test('게시 완료된 글은 고칠 수 없다', () => {
  expect(() =>
    transition(makePost({ status: 'posted' }), {
      type: 'edit',
      content: sampleContent(),
      issues: [],
    }),
  ).toThrow(TransitionError);
});

test('고친 글은 초안이 되고 새 검사 결과를 담는다', () => {
  const p = transition(makePost({ status: 'approved' }), {
    type: 'edit',
    content: sampleContent(),
    issues: ['x'],
  });
  expect(p).toMatchObject({ status: 'draft', issues: ['x'] });
});

test('게시물 주소는 채널별 접두사와 /post/를 확인한다', () => {
  expect(isValidPostUrl('instagram', 'https://www.instagram.com/reel/abc/')).toBe(true);
  expect(isValidPostUrl('instagram', 'https://www.instagram.com/gdg/')).toBe(false);
  expect(isValidPostUrl('threads', 'https://www.threads.com/@gdg/post/abc')).toBe(true);
  expect(isValidPostUrl('threads', 'https://www.threads.net/@gdg/post/abc')).toBe(true);
  expect(isValidPostUrl('threads', 'https://www.threads.com/@gdg')).toBe(false);
});

test('승인한 글을 고치면 초안으로 돌아가며 발행 방식은 비우고 예약은 둔다', () => {
  const p = transition(
    makePost({ status: 'approved', publishMode: 'manual', scheduledAt: '2026-12-03T03:00:00Z' }),
    { type: 'edit', content: sampleContent(), issues: [] },
  );
  expect(p).toMatchObject({
    status: 'draft',
    publishMode: null,
    scheduledAt: '2026-12-03T03:00:00Z',
  });
});

test('스레드 주소는 앞뒤 공백을 떼고 경로에 /post/가 있어야 하며 쿼리의 /post/는 인정하지 않는다', () => {
  expect(isValidPostUrl('threads', ' https://www.threads.com/@gdg/post/abc ')).toBe(true);
  expect(isValidPostUrl('threads', 'https://www.threads.com/@gdg?x=/post/')).toBe(false);
  const p = transition(makePost({ status: 'approved' }), {
    type: 'markPosted',
    urls: { instagram: ' https://www.instagram.com/p/a/ ' },
  });
  expect(p.publishedUrls.instagram).toBe('https://www.instagram.com/p/a/');
});

const revise = (over: Partial<Extract<PostAction, { type: 'revise' }>> = {}): PostAction => ({
  type: 'revise',
  content: sampleContent(),
  issues: [],
  previousContent: sampleContent(),
  log: { at: 'x', by: 'a@gdg.dev', scope: { kind: 'caption' }, instruction: '더 짧게' },
  ...over,
});

test('승인된 글을 고치면 초안으로 돌아가고 발행 방식을 비우며 기록을 남긴다', () => {
  const p = transition(makePost({ status: 'approved', publishMode: 'auto' }), revise());
  expect(p.status).toBe('draft');
  expect(p.publishMode).toBeNull();
  expect(p.revisionLog).toHaveLength(1);
  expect(p.previousContent).toEqual(sampleContent());
});

test('수정 기록은 최근 20건만 남긴다', () => {
  const log = { at: 'x', by: 'a@gdg.dev', scope: { kind: 'all' as const }, instruction: 'i' };
  const old = Array.from({ length: 20 }, (_, i) => ({ ...log, instruction: `old${i}` }));
  const p = transition(makePost({ revisionLog: old }), revise());
  expect(p.revisionLog).toHaveLength(20);
  expect(p.revisionLog[0].instruction).toBe('old1');
  expect(p.revisionLog[19].instruction).toBe('더 짧게');
});

test('게시 완료됐거나 만드는 중인 글은 AI로 고칠 수 없다', () => {
  for (const status of ['posted', 'generating'] as const)
    expect(() => transition(makePost({ status }), revise())).toThrow(TransitionError);
});

test('되돌리면 이전 내용으로 돌아가고 이전 내용은 비우며 검사를 다시 돌린다', () => {
  const before = sampleContent();
  before.threads.text = '결론적으로 좋습니다';
  const p = transition(makePost({ status: 'approved', previousContent: before }), {
    type: 'undoRevision',
  });
  expect(p.content).toEqual(before);
  expect(p.previousContent).toBeNull();
  expect(p.status).toBe('draft');
  expect(p.issues).toContain('금지 표현 「결론적으로」를 썼습니다');
});

test('되돌릴 내용이 없으면 되돌릴 수 없다', () => {
  expect(() => transition(makePost(), { type: 'undoRevision' })).toThrow(TransitionError);
});

const igPublished = {
  state: 'published',
  containerId: 'c1',
  mediaId: 'm1',
  permalink: 'https://www.instagram.com/p/abc/',
  error: null,
  attemptedAt: null,
} as const;

test('자동 발행에 실패한 글은 다시 시도하면 승인으로 돌아가고 성공한 채널 상태는 그대로다', () => {
  const failed = makePost({
    status: 'failed',
    publishMode: 'auto',
    error: '스레드: 실패',
    publish: { instagram: igPublished, threads: null, lockedUntil: null, lockedBy: null },
  });
  const p = transition(failed, { type: 'retryPublish' });
  expect(p).toMatchObject({ status: 'approved', publishMode: 'auto', error: null });
  expect(p.publish.instagram).toEqual(igPublished);
  // 생성에 실패한 글(발행 방식 없음)은 다시 발행할 수 없다.
  expect(() => transition(makePost({ status: 'failed' }), { type: 'retryPublish' })).toThrow(
    TransitionError,
  );
});

test('직접 올리기로 바꾸면 승인 상태로 남고 발행 방식만 바뀐다', () => {
  for (const status of ['failed', 'approved'] as const) {
    const p = transition(makePost({ status, publishMode: 'auto', error: 'x' }), {
      type: 'switchToManual',
    });
    expect(p).toMatchObject({ status: 'approved', publishMode: 'manual', error: null });
  }
  expect(() => transition(makePost({ status: 'draft' }), { type: 'switchToManual' })).toThrow(
    TransitionError,
  );
  expect(() => transition(makePost({ status: 'failed' }), { type: 'switchToManual' })).toThrow(
    TransitionError,
  );
});

test('내용을 바꾸면 게시되지 않은 채널의 컨테이너를 버리고 게시된 채널은 남긴다', () => {
  const thContainer = { ...igPublished, state: 'failed', mediaId: null, permalink: null } as const;
  const post = makePost({
    status: 'failed',
    publishMode: 'auto',
    previousContent: sampleContent(),
    publish: { instagram: igPublished, threads: thContainer, lockedUntil: null, lockedBy: null },
  });
  const edited = transition(post, { type: 'edit', content: sampleContent(), issues: [] });
  const revised = transition(post, {
    type: 'revise',
    content: sampleContent(),
    issues: [],
    previousContent: sampleContent(),
    log: { at: 'x', by: 'a', scope: { kind: 'all' }, instruction: 'i' },
  });
  const undone = transition(post, { type: 'undoRevision' });
  for (const p of [edited, revised, undone]) {
    expect(p.publish).toEqual({
      instagram: igPublished,
      threads: null,
      lockedUntil: null,
      lockedBy: null,
    });
  }
});
