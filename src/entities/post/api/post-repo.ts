import { and, collection, doc, onSnapshot, or, query, updateDoc, where } from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import { type Post, postSchema } from '../model/schema';

/**
 * 게시글을 구독한다. `eventId`가 같은 글, 또는 `range`(`YYYY-MM-DD`, `to`는 제외)에 예약된 글
 * (예약이 없으면 만든 날이 `range`에 든 글)이다. 문서가 스키마에 맞지 않으면 `onError`로 알린다.
 */
export function subscribePosts(
  filter: { eventId: string } | { range: { from: string; to: string } },
  onData: (data: Post[]) => void,
  onError: (e: Error) => void,
) {
  const posts = collection(getDb(), 'posts');
  const q =
    'eventId' in filter
      ? query(posts, where('eventId', '==', filter.eventId))
      : query(
          posts,
          or(
            and(
              where('scheduledAt', '>=', filter.range.from),
              where('scheduledAt', '<', filter.range.to),
            ),
            and(
              where('scheduledAt', '==', null),
              where('createdAt', '>=', filter.range.from),
              where('createdAt', '<', filter.range.to),
            ),
          ),
        );
  return onSnapshot(
    q,
    (snap) => {
      try {
        onData(snap.docs.map((d) => postSchema.parse({ ...d.data(), id: d.id })));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** 문서가 없으면 `null`. */
export function subscribePost(
  id: string,
  onData: (data: Post | null) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    doc(getDb(), 'posts', id),
    (snap) => {
      try {
        onData(snap.exists() ? postSchema.parse({ ...snap.data(), id: snap.id }) : null);
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

export function updatePost(id: string, patch: Partial<Omit<Post, 'id'>>) {
  return updateDoc(doc(getDb(), 'posts', id), patch);
}
