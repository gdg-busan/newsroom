import {
  Bytes,
  collection,
  doc,
  type Firestore,
  getDoc,
  onSnapshot,
  writeBatch,
} from 'firebase/firestore';
import type { SlidePhoto } from '@/entities/post/@x/review-photo';
import { getDb } from '@/shared/lib/firebase';
import {
  PHOTO_SIZE,
  type ReviewPhoto,
  reviewPhotoSchema,
  type SelectionChange,
} from '../model/schema';

const photosOf = (db: Firestore, eventId: string) => collection(db, 'events', eventId, 'photos');
const blobOf = (db: Firestore, { eventId, photoId }: SlidePhoto) =>
  doc(db, 'events', eventId, 'photos', photoId, 'blob', 'full');

const toBytes = async (b: Blob) => Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer()));

/** 미리보기 문서만 구독한다. 올린 순서대로. 깨진 문서는 건너뛰고 id만 로그에 남긴다. */
export function subscribePhotos(
  eventId: string,
  onData: (photos: ReviewPhoto[]) => void,
  onError: (e: Error) => void,
) {
  return onSnapshot(
    photosOf(getDb(), eventId),
    (snap) =>
      onData(
        snap.docs
          .flatMap((d) => {
            const data = d.data();
            const thumb = data.thumb instanceof Bytes ? data.thumb.toUint8Array() : data.thumb;
            const parsed = reviewPhotoSchema.safeParse({ ...data, thumb, id: d.id });
            if (!parsed.success) console.error('깨진 사진 문서를 건너뜁니다', d.id);
            return parsed.success ? [parsed.data] : [];
          })
          .sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt)),
      ),
    onError,
  );
}

/** 원본 JPEG(1080×1350). 크게 보기에만 쓴다. 원본 문서가 없으면 `null`. */
export async function readPhotoFull(ref: SlidePhoto): Promise<Uint8Array | null> {
  const data = (await getDoc(blobOf(getDb(), ref))).data()?.data;
  return data instanceof Bytes ? data.toUint8Array() : null;
}

/** 미리보기·원본 두 문서를 한 batch로 쓴다. */
export async function uploadPhoto(
  eventId: string,
  p: { full: Blob; thumb: Blob; by: string },
): Promise<void> {
  const db = getDb();
  const ref = doc(photosOf(db, eventId));
  const [thumb, data] = await Promise.all([toBytes(p.thumb), toBytes(p.full)]);
  const batch = writeBatch(db);
  batch.set(ref, {
    thumb,
    width: PHOTO_SIZE.width,
    height: PHOTO_SIZE.height,
    size: p.full.size,
    uploadedAt: new Date().toISOString(),
    uploadedBy: p.by,
    selectedOrder: null,
    usedByPostId: null,
  });
  batch.set(blobOf(db, { eventId, photoId: ref.id }), { data });
  await batch.commit();
}

// ponytail: 두 운영진이 동시에 고르면 번호가 겹칠 수 있다. 겹치면 다시 누르면 풀린다. 문제가 되면 트랜잭션으로 바꾼다.
export async function updateSelection(eventId: string, changes: SelectionChange[]): Promise<void> {
  if (!changes.length) return;
  const db = getDb();
  const batch = writeBatch(db);
  for (const c of changes)
    batch.update(doc(photosOf(db, eventId), c.id), { selectedOrder: c.selectedOrder });
  await batch.commit();
}

/** 사진마다 미리보기·원본 두 문서를 지운다. batch 500건 제한 안이다(행사 하나에 30장). */
export async function deletePhotos(refs: SlidePhoto[]): Promise<void> {
  if (!refs.length) return;
  const db = getDb();
  const batch = writeBatch(db);
  for (const r of refs) {
    batch.delete(doc(db, 'events', r.eventId, 'photos', r.photoId));
    batch.delete(blobOf(db, r));
  }
  await batch.commit();
}
