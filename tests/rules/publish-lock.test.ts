// @vitest-environment node
// 게시 작업의 잠금·진행 저장·마무리를 실제 Firestore 트랜잭션(에뮬레이터)으로 확인한다.
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { makePost } from '@/entities/post';
import { firestorePublishRepo } from '@/features/publish-post/api/run-publish.server';

const app = initializeApp({ projectId: 'gdg-rules-test' }, 'publish-lock');
let db: Firestore;
const NOW = new Date('2026-12-03T03:00:00Z');

beforeAll(() => {
  db = getFirestore(app);
});
afterAll(() => deleteApp(app));

beforeEach(async () => {
  const { id, ...post } = makePost({
    id: 'lock1',
    status: 'approved',
    publishMode: 'auto',
    scheduledAt: '2026-12-03T02:00:00Z',
  });
  await db.doc(`posts/${id}`).set(post);
});

test('동시에 잡으면 하나만 잡고, 잠금이 만료되면 다시 잡는다', async () => {
  const repo = firestorePublishRepo(db);
  const results = await Promise.all([repo.claim('lock1', NOW), repo.claim('lock1', NOW)]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await repo.claim('lock1', new Date(NOW.getTime() + 5 * 60_000))).toBeNull();
  expect(await repo.claim('lock1', new Date(NOW.getTime() + 11 * 60_000))).not.toBeNull();
});

test('채널 진행 상태를 저장하고 마무리하면 게시 완료와 주소를 쓰고 잠금을 푼다', async () => {
  const repo = firestorePublishRepo(db);
  expect(await repo.claim('lock1', NOW)).not.toBeNull();
  const ig = {
    state: 'published',
    containerId: 'c',
    mediaId: 'm',
    permalink: 'https://www.instagram.com/p/abc/',
    error: null,
    attemptedAt: null,
  } as const;
  const th = { ...ig, permalink: 'https://www.threads.com/@gdgbusan/post/abc' };
  await repo.saveChannel('lock1', 'instagram', ig);
  expect((await db.doc('posts/lock1').get()).data()?.publish).toMatchObject({
    instagram: ig,
    threads: null,
  });
  expect(await repo.finish('lock1', { instagram: ig, threads: th, lockedUntil: null })).toBe(
    'posted',
  );
  const saved = (await db.doc('posts/lock1').get()).data();
  expect(saved).toMatchObject({
    status: 'posted',
    publishedUrls: { instagram: ig.permalink, threads: th.permalink },
    publish: { lockedUntil: null },
  });
  expect(saved?.updatedAt).toEqual(expect.any(String));
});
