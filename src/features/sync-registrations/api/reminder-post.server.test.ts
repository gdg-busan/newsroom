import type { Firestore } from 'firebase-admin/firestore';
import { expect, test } from 'vitest';
import { hasReminderPost, reminderPostId } from './reminder-post.server';

const dbWith = (docs: Record<string, { status: string }>) =>
  ({
    doc: (path: string) => ({
      get: async () => ({ exists: path in docs, data: () => docs[path] }),
    }),
  }) as unknown as Firestore;

test('리마인드 글 ID는 행사와 단계로 고정된다', () => {
  expect(reminderPostId('e1')).toBe('e1__deadlineReminder');
});

test('글이 있으면 반려된 글이어도 있는 것으로 본다', async () => {
  for (const status of ['draft', 'failed', 'rejected', 'published']) {
    expect(await hasReminderPost(dbWith({ 'posts/e1__deadlineReminder': { status } }), 'e1')).toBe(
      true,
    );
  }
  expect(await hasReminderPost(dbWith({}), 'e1')).toBe(false);
});
