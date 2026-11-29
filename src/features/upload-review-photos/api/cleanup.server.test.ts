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

test('게시된 글·없어진 글·없어진 행사의 사진과 30일 지난 미사용 사진을 지우고, 실패·발행 중 글의 사진은 남긴다', async () => {
  const photos: Record<string, ReturnType<typeof photo>> = {
    'e1/photos/posted': photo(daysAgo(1), 'pPosted'),
    'e1/photos/old': photo(daysAgo(31)),
    'e1/photos/recent': photo(daysAgo(29)),
    'e1/photos/failed': photo(daysAgo(31), 'pFailed'),
    'e1/photos/locked': photo(daysAgo(31), 'pLocked'),
    'e1/photos/draftOld': photo(daysAgo(31), 'pDraft'),
    'e1/photos/draftNew': photo(daysAgo(2), 'pDraft'),
    'e1/photos/noPost': photo(daysAgo(1), 'pGone'),
    'gone/photos/orphan': photo(daysAgo(1)),
  };
  const docs: Record<string, Record<string, unknown>> = {
    'events/e1': { title: '행사' },
    'posts/pPosted': post('posted'),
    'posts/pFailed': post('failed'),
    'posts/pLocked': post('approved', {
      lockedUntil: new Date(NOW.getTime() + 60_000).toISOString(),
      lockedBy: 'run',
    }),
    'posts/pDraft': post('draft'),
    // 이름이 같은 다른 컬렉션은 건드리지 않는다
    'albums/a1/photos/x': { uploadedAt: daysAgo(90) },
  };
  for (const [p, d] of Object.entries(photos)) {
    docs[`events/${p}`] = d;
    docs[`events/${p}/blob/full`] = { data: new Uint8Array([1]) };
  }
  const { db, store } = fakeFirestore(docs);

  expect(await cleanupReviewPhotos(db as never, NOW)).toEqual({ deleted: 5 });
  const left = (p: string) => store.has(`events/${p}`) && store.has(`events/${p}/blob/full`);
  const gone = (p: string) => !store.has(`events/${p}`) && !store.has(`events/${p}/blob/full`);
  for (const p of ['posted', 'old', 'draftOld', 'noPost'])
    expect(gone(`e1/photos/${p}`)).toBe(true);
  expect(gone('gone/photos/orphan')).toBe(true);
  for (const p of ['recent', 'failed', 'locked', 'draftNew'])
    expect(left(`e1/photos/${p}`)).toBe(true);
  expect(store.has('albums/a1/photos/x')).toBe(true);
});
