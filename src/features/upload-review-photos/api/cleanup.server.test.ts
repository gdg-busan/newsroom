import { expect, test } from 'vitest';
import { makePost } from '@/entities/post';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { cleanupReviewPhotos } from './cleanup.server';

const NOW = new Date('2026-12-31T00:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
const photo = (uploadedAt: string, usedByPostId: string | null = null) => ({
  thumb: new Uint8Array([1]),
  width: 1080,
  height: 1350,
  size: 1,
  uploadedAt,
  uploadedBy: 'u1',
  selectedOrder: null,
  usedByPostId,
});
const post = (status: string, publish = {}) => {
  const { id: _id, ...p } = makePost({ status: status as never });
  return { ...p, publish: { ...p.publish, ...publish } };
};

const channel = { state: 'failed', containerId: 'c', mediaId: null, permalink: null };

test('게시된 글·없어진 글·없어진 행사의 사진과 30일 지난 미사용 사진을 지우고, 쓰이거나 발행을 기다리는 글의 사진은 남긴다', async () => {
  const photos: Record<string, ReturnType<typeof photo>> = {
    'e1/photos/posted': photo(daysAgo(1), 'pPosted'),
    'e1/photos/old': photo(daysAgo(31)),
    'e1/photos/recent': photo(daysAgo(29)),
    'e1/photos/approved': photo(daysAgo(31), 'pApproved'),
    'e1/photos/generating': photo(daysAgo(31), 'pGenerating'),
    'e1/photos/failedSent': photo(daysAgo(31), 'pFailedSent'),
    'e1/photos/failedGen': photo(daysAgo(31), 'pFailedGen'),
    'e1/photos/locked': photo(daysAgo(31), 'pLocked'),
    'e1/photos/draftOld': photo(daysAgo(31), 'pDraft'),
    'e1/photos/rejectedOld': photo(daysAgo(31), 'pRejected'),
    'e1/photos/draftNew': photo(daysAgo(2), 'pDraft'),
    'e1/photos/noPost': photo(daysAgo(1), 'pGone'),
    'gone/photos/orphan': photo(daysAgo(1)),
    'gone/photos/orphanApproved': photo(daysAgo(1), 'pApproved'),
  };
  const docs: Record<string, Record<string, unknown>> = {
    'events/e1': { title: '행사' },
    'posts/pPosted': post('posted'),
    'posts/pApproved': post('approved'),
    'posts/pGenerating': post('generating'),
    'posts/pFailedSent': post('failed', { threads: channel }),
    'posts/pFailedGen': post('failed'),
    'posts/pLocked': post('draft', {
      lockedUntil: new Date(NOW.getTime() + 60_000).toISOString(),
      lockedBy: 'run',
    }),
    'posts/pDraft': post('draft'),
    'posts/pRejected': post('rejected'),
    // 이름이 같은 다른 컬렉션은 건드리지 않는다
    'albums/a1/photos/x': { uploadedAt: daysAgo(90) },
  };
  for (const [p, d] of Object.entries(photos)) {
    docs[`events/${p}`] = d;
    docs[`events/${p}/blob/full`] = { data: new Uint8Array([1]) };
  }
  const { db, store } = fakeFirestore(docs);

  const left = (p: string) => store.has(`events/${p}`) && store.has(`events/${p}/blob/full`);
  const gone = (p: string) => !store.has(`events/${p}`) && !store.has(`events/${p}/blob/full`);
  const deleted = ['posted', 'old', 'failedGen', 'draftOld', 'rejectedOld', 'noPost'];
  const kept = ['recent', 'approved', 'generating', 'failedSent', 'locked', 'draftNew'];
  expect(await cleanupReviewPhotos(db as never, NOW)).toEqual({ deleted: deleted.length + 1 });
  for (const p of deleted) expect(gone(`e1/photos/${p}`), p).toBe(true);
  for (const p of kept) expect(left(`e1/photos/${p}`), p).toBe(true);
  expect(gone('gone/photos/orphan')).toBe(true);
  expect(left('gone/photos/orphanApproved')).toBe(true);
  expect(store.has('albums/a1/photos/x')).toBe(true);
});
