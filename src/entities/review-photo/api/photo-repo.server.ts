import type { Firestore } from 'firebase-admin/firestore';
import type { SlidePhoto } from '@/entities/post/@x/review-photo';
import { type ReviewPhoto, reviewPhotoSchema } from '../model/schema';

const photoPath = ({ eventId, photoId }: SlidePhoto) => `events/${eventId}/photos/${photoId}`;

/** 사진 원본 JPEG. 문서가 없거나 `data`가 바이트가 아니면 `null`. */
export async function readPhotoJpeg(db: Firestore, ref: SlidePhoto): Promise<Buffer | null> {
  const snap = await db.doc(`${photoPath(ref)}/blob/full`).get();
  const data = snap.exists ? snap.data()?.data : undefined;
  // `instanceof`는 실행 환경(realm)이 다르면 틀리므로 `ArrayBuffer.isView`로 본다.
  return ArrayBuffer.isView(data)
    ? Buffer.from(data.buffer, data.byteOffset, data.byteLength)
    : null;
}

/** 행사의 사진 미리보기 문서. 깨진 문서는 건너뛰고 id만 로그에 남긴다. */
export async function listEventPhotos(db: Firestore, eventId: string): Promise<ReviewPhoto[]> {
  const snap = await db.collection(`events/${eventId}/photos`).get();
  return snap.docs.flatMap((d) => {
    const parsed = reviewPhotoSchema.safeParse({ ...d.data(), id: d.id });
    if (!parsed.success) console.error('깨진 사진 문서를 건너뜁니다', d.id);
    return parsed.success ? [parsed.data] : [];
  });
}

/** 사진마다 미리보기·원본 두 문서를 지운다. */
export async function deletePhotosAdmin(db: Firestore, refs: SlidePhoto[]): Promise<void> {
  if (!refs.length) return;
  const batch = db.batch();
  for (const r of refs) {
    batch.delete(db.doc(photoPath(r)));
    batch.delete(db.doc(`${photoPath(r)}/blob/full`));
  }
  await batch.commit();
}
