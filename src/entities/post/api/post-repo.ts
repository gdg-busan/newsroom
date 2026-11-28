import { collection, doc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import { type Post, postSchema } from '../model/schema';

/** `eventId`가 같은 게시글을 구독한다. 문서가 스키마에 맞지 않으면 `onError`로 알린다. */
export function subscribePosts(
  filter: { eventId: string },
  onData: (data: Post[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    query(collection(getDb(), 'posts'), where('eventId', '==', filter.eventId)),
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
