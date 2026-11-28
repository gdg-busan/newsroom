import { expect, test } from 'vitest';
import { makePost, POST_STATUSES, postTab, provisionalTitle } from '..';

test('글 탭: 초안·재확인 필요는 검사 문제와 관계없이 승인 대기, 실패는 따로 둔다', () => {
  for (const status of POST_STATUSES) expect(postTab({ status })).toBeTruthy();
  expect(postTab({ status: 'draft' })).toBe('waiting');
  expect(postTab({ status: 'needsRecheck' })).toBe('waiting');
  expect(postTab({ status: 'failed' })).toBe('failed');
  expect(postTab({ status: 'approved' })).toBe('scheduled');
});

test('제목이 아직 없는 일반 글은 메모 앞부분이나 「기술 소식 (생성 중)」을 임시 제목으로 쓴다', () => {
  const base = { eventId: null, stage: null, content: null } as const;
  expect(provisionalTitle(makePost({ ...base, kind: 'notice', memo: '가'.repeat(40) }))).toBe(
    `${'가'.repeat(30)}…`,
  );
  expect(provisionalTitle(makePost({ ...base, kind: 'notice', memo: '짧은 메모\n둘째 줄' }))).toBe(
    '짧은 메모 둘째 줄',
  );
  expect(provisionalTitle(makePost({ ...base, kind: 'news', status: 'generating' }))).toBe(
    '기술 소식 (생성 중)',
  );
  expect(provisionalTitle(makePost({ ...base, kind: 'news', status: 'failed' }))).toBe('빌더 노트');
  expect(provisionalTitle(makePost({ kind: 'notice', memo: '메모' }))).toBe('제목 1');
});
