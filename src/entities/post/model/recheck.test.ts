import { expect, test } from 'vitest';
import { makePost } from './factories';
import { postsNeedingRecheck } from './recheck';

test('확정된 날짜가 바뀌면 그 날짜를 쓴 승인 글이 재확인 대상이 된다', () => {
  const posts = [
    makePost({ id: 'p1', status: 'approved', usedFields: ['date'] }),
    makePost({ id: 'p2', status: 'posted', usedFields: ['date'] }),
    makePost({ id: 'p3', status: 'draft', usedFields: ['venue'] }),
  ];
  expect(postsNeedingRecheck(posts, ['date'])).toEqual(['p1']);
});

test('초안과 이미 재확인 필요인 글도 대상이다', () => {
  const posts = [
    makePost({ id: 'p1', status: 'draft', usedFields: ['date'] }),
    makePost({ id: 'p2', status: 'needsRecheck', usedFields: ['date'] }),
    makePost({ id: 'p3', status: 'rejected', usedFields: ['date'] }),
  ];
  expect(postsNeedingRecheck(posts, ['date'])).toEqual(['p1', 'p2']);
});

test('바뀐 키가 없으면 빈 목록이다', () => {
  expect(postsNeedingRecheck([makePost({ usedFields: ['date'] })], [])).toEqual([]);
});
