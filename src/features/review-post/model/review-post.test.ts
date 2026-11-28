import { beforeEach, expect, test, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  calls: [] as { seen: string | null; build: (p: unknown) => unknown }[],
}));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  updatePostIfUnchanged: async (
    _id: string,
    seen: string | null,
    build: (p: unknown) => unknown,
  ) => {
    repo.calls.push({ seen, build });
  },
}));

import { DEFAULT_BANNED_PHRASES, makePost, sampleContent } from '@/entities/post';
import { applyPostAction, savePostEdit } from './review-post';

beforeEach(() => {
  repo.calls = [];
});

const patchFor = async (
  post: ReturnType<typeof makePost>,
  action: Parameters<typeof applyPostAction>[1],
  fresh = post,
) => {
  await applyPostAction(post, action);
  return repo.calls[0].build(fresh);
};

test('각 동작은 자기가 바꾸는 필드만 쓴다', async () => {
  const draft = makePost({ status: 'draft' });
  expect(
    await patchFor(draft, {
      type: 'approve',
      scheduledAt: '2026-12-03T12:00:00+09:00',
      publishMode: 'manual',
    }),
  ).toEqual({
    status: 'approved',
    scheduledAt: '2026-12-03T12:00:00+09:00',
    publishMode: 'manual',
  });
  repo.calls = [];
  expect(await patchFor(makePost({ status: 'approved' }), { type: 'reject' })).toEqual({
    status: 'rejected',
  });
  repo.calls = [];
  expect(
    await patchFor(makePost({ status: 'approved' }), {
      type: 'markPosted',
      urls: { instagram: 'https://www.instagram.com/p/a/' },
    }),
  ).toEqual({ status: 'posted', publishedUrls: { instagram: 'https://www.instagram.com/p/a/' } });
});

test('전이는 사용자가 본 글이 아니라 최신 글에 적용하고 본 updatedAt을 넘긴다', async () => {
  const seen = makePost({ status: 'draft', issues: [], updatedAt: 't1' });
  const fresh = makePost({ status: 'draft', issues: ['새 문제'], updatedAt: 't1' });
  await applyPostAction(seen, { type: 'approve', scheduledAt: 'x', publishMode: 'manual' });
  expect(repo.calls[0].seen).toBe('t1');
  expect(() => repo.calls[0].build(fresh)).toThrow();
});

test('수정 저장은 checkContext가 없으면 출처만으로, 메모와 금지 표현을 반영해 다시 검사한다', async () => {
  const content = sampleContent();
  content.threads.text = '혁신적인 소식. 써봤는데 좋았어요';
  const post = makePost({ sources: [], checkContext: null });
  await savePostEdit(post, { content, operatorMemo: '', bannedPhrases: ['혁신적인'] });
  const patch = repo.calls[0].build(post) as {
    issues: string[];
    operatorMemo: string;
    status: string;
    publishMode: null;
  };
  expect(patch.issues.join('\n')).toContain('혁신적인');
  expect(patch.issues.join('\n')).toContain('1인칭');
  expect(patch.status).toBe('draft');

  repo.calls = [];
  await savePostEdit(post, { content, operatorMemo: '직접 써 봤다', bannedPhrases: [] });
  const withMemo = repo.calls[0].build(post) as { issues: string[]; operatorMemo: string };
  expect(withMemo.issues.join('\n')).not.toContain('1인칭');
  expect(withMemo.operatorMemo).toBe('직접 써 봤다');
});

test('직접 고치면 되돌리기용 이전 내용을 비운다', async () => {
  const post = makePost({ previousContent: sampleContent() });
  await savePostEdit(post, { content: sampleContent(), operatorMemo: '', bannedPhrases: [] });
  const patch = repo.calls[0].build(post) as { previousContent: unknown };
  expect(patch.previousContent).toBeNull();
});

test('금지 표현 목록이 비어 있으면 기본 목록으로 검사한다', async () => {
  const content = sampleContent();
  content.threads.text = `${DEFAULT_BANNED_PHRASES[0]} 소식`;
  const post = makePost({ sources: [], checkContext: null });
  await savePostEdit(post, { content, operatorMemo: '', bannedPhrases: [] });
  const patch = repo.calls[0].build(post) as { issues: string[] };
  expect(patch.issues.join('\n')).toContain(DEFAULT_BANNED_PHRASES[0]);
});
