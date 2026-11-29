import {
  and,
  collection,
  doc,
  onSnapshot,
  or,
  query,
  runTransaction,
  updateDoc,
  where,
} from 'firebase/firestore';
import { nowSeoulIso } from '@/shared/lib/date';
import { getDb } from '@/shared/lib/firebase';
import { type Post, type PostStatus, postSchema } from '../model/schema';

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

/** 상태가 `statuses` 중 하나인 글을 구독한다. 문서가 스키마에 맞지 않으면 `onError`로 알린다. */
export function subscribePostsByStatus(
  statuses: PostStatus[],
  onData: (data: Post[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    query(collection(getDb(), 'posts'), where('status', 'in', statuses)),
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

/** 모든 글을 구독한다. 형식이 깨진 문서는 그 한 건만 건너뛰고 id만 남긴다. */
export function subscribeAllPosts(onData: (data: Post[]) => void, onError: (e: Error) => void) {
  return onSnapshot(
    collection(getDb(), 'posts'),
    (snap) =>
      onData(
        snap.docs.flatMap((d) => {
          const parsed = postSchema.safeParse({ ...d.data(), id: d.id });
          if (!parsed.success) console.warn(`글 ${d.id}의 형식이 올바르지 않아 건너뜁니다`);
          return parsed.success ? [parsed.data] : [];
        }),
      ),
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

export class StalePostError extends Error {
  constructor() {
    super('다른 사람이 글을 고쳤습니다. 새로고침 후 다시 시도해 주세요');
    this.name = 'StalePostError';
  }
}

/**
 * 사용자가 본 글(`seenUpdatedAt`)이 그대로일 때만 쓴다. 최신 문서를 읽어 `build`에 넘기고,
 * 그 결과를 `updatedAt`과 함께 저장한다. 그사이 바뀌었으면 `StalePostError`.
 */
export async function updatePostIfUnchanged(
  id: string,
  seenUpdatedAt: string | null,
  build: (fresh: Post) => Partial<Omit<Post, 'id'>>,
) {
  const ref = doc(getDb(), 'posts', id);
  await runTransaction(getDb(), async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error('글을 찾을 수 없습니다');
    const fresh = postSchema.parse({ ...snap.data(), id });
    if (fresh.updatedAt !== seenUpdatedAt) throw new StalePostError();
    tx.update(ref, { ...build(fresh), updatedAt: nowSeoulIso() });
  });
}
