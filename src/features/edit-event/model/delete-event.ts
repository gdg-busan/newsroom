import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  type Transaction,
  where,
} from 'firebase/firestore';
import { hasReachedChannels, isPublishLocked, type Post, postSchema } from '@/entities/post';
import { getDb } from '@/shared/lib/firebase';

/**
 * 행사를 지운다. 게시 잠금이 걸린 글이 있으면 아무것도 지우지 않고 `'locked'`를 돌려준다.
 * - 게시되지 않은 글: 삭제. 게시한 글: 남기고 `eventTitle`만 기록(화면에서 「삭제된 행사」로 보인다).
 * - 회의·그 회의의 할 일: 지우지 않고 `eventId`를 `null`로 바꿔 일반 회의로 돌린다.
 * - `events/{id}/private/ops`, `surveys/{id}`, 후기 사진(미리보기·원본 문서): 행사와 함께 삭제.
 * 한 트랜잭션이라 쓰기 500건 제한이 있다. 행사 하나의 글·회의·할 일은 그보다 훨씬 적고,
 * 사진은 30장(문서 60건)까지다.
 */
export async function deleteEvent(eventId: string): Promise<'deleted' | 'locked'> {
  const db = getDb();
  const byEvent = (name: string) =>
    getDocs(query(collection(db, name), where('eventId', '==', eventId)));
  const [postsSnap, meetingsSnap, tasksSnap, photosSnap] = await Promise.all([
    byEvent('posts'),
    byEvent('meetings'),
    byEvent('tasks'),
    getDocs(collection(db, 'events', eventId, 'photos')),
  ]);

  return runTransaction(db, async (tx: Transaction) => {
    const eventRef = doc(db, 'events', eventId);
    const event = await tx.get(eventRef);
    // 목록 조회 뒤 바뀌었을 수 있으므로 글은 트랜잭션 안에서 다시 읽는다.
    const posts: Post[] = [];
    for (const d of postsSnap.docs) {
      const fresh = await tx.get(d.ref);
      const parsed = fresh.exists() ? postSchema.safeParse({ ...fresh.data(), id: d.id }) : null;
      // 읽을 수 없는 글은 무엇인지 모르므로 지우지 않고 행사만 지운다.
      if (parsed?.success) posts.push(parsed.data);
    }
    const now = Date.now();
    if (posts.some((p) => isPublishLocked(p, now))) return 'locked' as const;

    const title = event.exists() ? String(event.data().title ?? '') : '';
    for (const p of posts) {
      const ref = doc(db, 'posts', p.id);
      if (hasReachedChannels(p)) tx.update(ref, { eventTitle: title });
      else tx.delete(ref);
    }
    for (const d of [...meetingsSnap.docs, ...tasksSnap.docs]) tx.update(d.ref, { eventId: null });
    tx.delete(doc(db, 'events', eventId, 'private', 'ops'));
    tx.delete(doc(db, 'surveys', eventId));
    for (const d of photosSnap.docs) {
      tx.delete(doc(db, 'events', eventId, 'photos', d.id));
      tx.delete(doc(db, 'events', eventId, 'photos', d.id, 'blob', 'full'));
    }
    tx.delete(eventRef);
    return 'deleted' as const;
  });
}
