import { beforeEach, expect, test, vi } from 'vitest';

const repo = vi.hoisted(() => ({
  calls: [] as { seen: string | null; build: (p: unknown) => unknown }[],
  fail: null as Error | null,
  deleted: [] as unknown[],
  deleteFail: null as Error | null,
}));
vi.mock('@/entities/review-photo', () => ({
  deletePhotos: async (refs: unknown) => {
    if (repo.deleteFail) throw repo.deleteFail;
    repo.deleted.push(refs);
  },
}));
vi.mock('@/entities/post', async (orig) => ({
  ...(await orig<typeof import('@/entities/post')>()),
  updatePostIfUnchanged: async (
    _id: string,
    seen: string | null,
    build: (p: unknown) => unknown,
  ) => {
    if (repo.fail) throw repo.fail;
    repo.calls.push({ seen, build });
  },
}));

import {
  DEFAULT_BANNED_PHRASES,
  makePost,
  photoRefsOf,
  postSchema,
  sampleContent,
  samplePhotoContent,
} from '@/entities/post';
import { applyPostAction, savePostEdit } from './review-post';

beforeEach(() => {
  repo.calls = [];
  repo.fail = null;
  repo.deleted = [];
  repo.deleteFail = null;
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

const markPosted = {
  type: 'markPosted',
  urls: { instagram: 'https://www.instagram.com/p/a/' },
} as const;

test('게시 완료를 기록하면 그 글의 사진을 지우고, 기록이 실패하면 지우지 않는다', async () => {
  const post = makePost({ status: 'approved', content: samplePhotoContent() });
  await applyPostAction(post, markPosted);
  expect(repo.deleted).toEqual([photoRefsOf(post.content)]);

  repo.deleted = [];
  repo.fail = new Error('stale');
  await expect(applyPostAction(post, markPosted)).rejects.toThrow('stale');
  expect(repo.deleted).toEqual([]);
});

test('사진 지우기가 실패해도 게시 완료 기록은 성공으로 끝난다', async () => {
  repo.deleteFail = new Error('permission');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  const post = makePost({ status: 'approved', content: samplePhotoContent() });
  await expect(applyPostAction(post, markPosted)).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith(expect.any(String), 'p1', 'Error');
  log.mockRestore();
});

test('수정 저장은 검사 재료의 허용 링크(후기 앨범 링크)를 받는다', async () => {
  const content = sampleContent();
  content.threads.text = '사진 https://photos.example.com/a';
  const post = makePost({
    sources: [],
    checkContext: {
      info: {},
      sources: [],
      material: '앨범 링크: https://photos.example.com/a',
      allowedUrls: ['https://photos.example.com/a'],
      maxEmoji: 3,
    },
  });
  await savePostEdit(post, { content, operatorMemo: '', bannedPhrases: [] });
  const patch = repo.calls[0].build(post) as { issues: string[] };
  expect(patch.issues.filter((i) => i.includes('링크'))).toEqual([]);
});

test('수정 저장은 이모지 한도가 없는 예전 글을 3으로, 있는 글은 저장된 한도로 검사한다', async () => {
  const content = sampleContent();
  content.instagram.caption = '모임 🎉🎉🎉🎉';
  const saved = (checkContext: object) =>
    postSchema.parse({ ...makePost({ sources: [] }), checkContext });
  const issuesFor = async (post: ReturnType<typeof saved>) => {
    repo.calls = [];
    await savePostEdit(post, { content, operatorMemo: '', bannedPhrases: [] });
    return (repo.calls[0].build(post) as { issues: string[] }).issues;
  };
  const old = { info: {}, sources: [], material: '' };
  expect(await issuesFor(saved(old))).toEqual(['이모지가 4개입니다(3개까지)']);
  expect(await issuesFor(saved({ ...old, maxEmoji: 4 }))).toEqual([]);
});
