import { collection, onSnapshot, query, where } from 'firebase/firestore';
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
