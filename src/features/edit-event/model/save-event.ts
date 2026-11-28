import { collection, doc, getDocs, query, where, writeBatch } from 'firebase/firestore';
import { changedConfirmedKeys, type Event, type EventOps } from '@/entities/event';
import { type Post, postSchema, postsNeedingRecheck } from '@/entities/post';
import { nowSeoulIso } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';

/**
 * 행사와 운영 정보를 한 batch로 저장한다.
 * 확정 공개 정보가 바뀌었으면 그 정보를 쓴 글을 `needsRecheck`로 바꾸고, 새로 바뀐 글 수를 돌려준다.
 */
export async function saveEvent(
  prev: Event,
  next: Event,
  ops?: EventOps,
): Promise<{ recheckCount: number }> {
  const batch = writeBatch(getDb());
  const { id, ...data } = next;
  batch.set(doc(getDb(), 'events', id), data);
  if (ops) batch.set(doc(getDb(), 'events', id, 'private', 'ops'), ops);

  let recheckCount = 0;
  const changed = changedConfirmedKeys(prev, next);
  if (changed.length > 0) {
    const snap = await getDocs(query(collection(getDb(), 'posts'), where('eventId', '==', id)));
    const posts: Post[] = snap.docs.map((d) => postSchema.parse({ ...d.data(), id: d.id }));
    const byId = new Map(posts.map((p) => [p.id, p]));
    for (const postId of postsNeedingRecheck(posts, changed)) {
      if (byId.get(postId)?.status === 'needsRecheck') continue;
      batch.update(doc(getDb(), 'posts', postId), {
        status: 'needsRecheck',
        updatedAt: nowSeoulIso(),
      });
      recheckCount += 1;
    }
  }
  await batch.commit();
  return { recheckCount };
}
