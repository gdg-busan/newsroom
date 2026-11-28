import type { Firestore } from 'firebase-admin/firestore';

export const reminderPostId = (eventId: string) => `${eventId}__deadlineReminder`;

/**
 * 마감 리마인드 글이 있으면 상태와 관계없이 있는 것으로 본다. 반려한 글도 포함한다.
 * 다시 만들려면 운영진이 직접 요청한다.
 */
export async function hasReminderPost(db: Firestore, eventId: string): Promise<boolean> {
  return (await db.doc(`posts/${reminderPostId(eventId)}`).get()).exists;
}
