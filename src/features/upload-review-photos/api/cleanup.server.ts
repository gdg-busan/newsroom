import type { Firestore } from 'firebase-admin/firestore';
import type { SlidePhoto } from '@/entities/post';
import { deletePhotosAdmin } from '@/entities/review-photo/api/photo-repo.server';

/** 올린 지 이만큼 지났는데 게시된 글에 쓰이지 않은 사진은 지운다(설계자 판단). */
export const PHOTO_RETENTION_DAYS = 30;

type PostState = { status: unknown; publish?: { lockedUntil?: string | null } } | null;

/**
 * 매일 정리 작업. 모든 행사의 사진(`collectionGroup('photos')`) 중 아래를 지운다.
 * - 쓰는 글이 게시 완료(`posted`)됐거나, 쓰는 글이 없어졌거나, 행사가 없어진 사진
 * - 올린 지 30일이 지났는데 게시된 글에 쓰이지 않은 사진
 * 실패(`failed`)했거나 발행 작업이 잡은 글의 사진은 다시 시도할 때 카드 경로가 읽으므로 30일이 지나도 남긴다.
 */
export async function cleanupReviewPhotos(db: Firestore, now: Date): Promise<{ deleted: number }> {
  const cutoff = now.getTime() - PHOTO_RETENTION_DAYS * 86_400_000;
  const posts = new Map<string, Promise<PostState>>();
  const events = new Map<string, Promise<boolean>>();
  const postOf = (id: string) => {
    if (!posts.has(id))
      posts.set(
        id,
        db
          .doc(`posts/${id}`)
          .get()
          .then((s) => (s.exists ? (s.data() as PostState) : null)),
      );
    return posts.get(id) as Promise<PostState>;
  };
  const eventExists = (id: string) => {
    if (!events.has(id))
      events.set(
        id,
        db
          .doc(`events/${id}`)
          .get()
          .then((s) => s.exists),
      );
    return events.get(id) as Promise<boolean>;
  };

  const snap = await db.collectionGroup('photos').get();
  const targets: SlidePhoto[] = [];
  for (const d of snap.docs) {
    const [root, eventId, , photoId, ...rest] = d.ref.path.split('/');
    // `events/{eventId}/photos/{photoId}`만 본다. 이름이 같은 다른 컬렉션은 건드리지 않는다.
    if (root !== 'events' || rest.length || !eventId || !photoId) continue;
    const { uploadedAt, usedByPostId } = d.data() as {
      uploadedAt?: unknown;
      usedByPostId?: unknown;
    };
    const used = typeof usedByPostId === 'string' && usedByPostId ? usedByPostId : null;
    const post = used ? await postOf(used) : null;
    const retrying =
      !!post &&
      (post.status === 'failed' ||
        // `isPublishLocked`와 같은 판정. 검증 전 문서라 잠금 시각만 읽는다.
        (!!post.publish?.lockedUntil && Date.parse(post.publish.lockedUntil) > now.getTime()));
    const remove =
      post?.status === 'posted' ||
      (!retrying &&
        ((used !== null && !post) ||
          (typeof uploadedAt === 'string' && Date.parse(uploadedAt) < cutoff) ||
          !(await eventExists(eventId))));
    if (remove) targets.push({ eventId, photoId });
  }
  await deletePhotosAdmin(db, targets);
  return { deleted: targets.length };
}
