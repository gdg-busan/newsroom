import { expect, test } from 'vitest';
import { isValidPostUrl, makePost, sampleContent, TransitionError, transition } from '..';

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
