// @vitest-environment node
// 게시 작업의 잠금·진행 저장·마무리를 실제 Firestore 트랜잭션(에뮬레이터)으로 확인한다.
import { deleteApp, initializeApp } from 'firebase-admin/app';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';
import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest';
import { makePost } from '@/entities/post';
import { firestorePublishRepo } from '@/features/publish-post/api/run-publish.server';
import { PublishAbortError } from '@/shared/lib/meta/graph.server';

const app = initializeApp({ projectId: 'gdg-rules-test' }, 'publish-lock');
let db: Firestore;
const NOW = new Date('2026-12-03T03:00:00Z');
const later = (min: number) => new Date(NOW.getTime() + min * 60_000);
const ig = {
  state: 'published',
  containerId: 'c',
  mediaId: 'm',
  permalink: 'https://www.instagram.com/p/abc/',
  error: null,
  attemptedAt: null,
  stale: false,
} as const;
const th = { ...ig, permalink: 'https://www.threads.com/@gdgbusan/post/abc' };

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

test('동시에 잡으면 하나만 잡고, 잠금은 30분 뒤에야 다시 잡힌다', async () => {
  const repo = firestorePublishRepo(db);
  const results = await Promise.all([
    repo.claim('lock1', 'run-a', NOW),
    repo.claim('lock1', 'run-b', NOW),
  ]);
  expect(results.filter(Boolean)).toHaveLength(1);
  expect(await repo.claim('lock1', 'run-c', later(25))).toBeNull();
  expect(await repo.claim('lock1', 'run-c', later(31))).not.toBeNull();
});

test('잠금을 잃은 실행의 저장·확인은 거부되고 마무리도 쓰지 않는다', async () => {
  const repo = firestorePublishRepo(db);
  expect(await repo.claim('lock1', 'run-a', NOW)).not.toBeNull();
  expect(await repo.claim('lock1', 'run-b', later(31))).not.toBeNull();
  await expect(
    repo.saveChannel('lock1', 'run-a', 'instagram', ig, later(32)),
  ).rejects.toBeInstanceOf(PublishAbortError);
  await expect(repo.assertOwned('lock1', 'run-a', later(32))).rejects.toBeInstanceOf(
    PublishAbortError,
  );
  expect(await repo.finish('lock1', 'run-a')).toBe('skipped');
  const saved = (await db.doc('posts/lock1').get()).data();
  expect(saved?.publish).toMatchObject({ instagram: null, lockedBy: 'run-b' });
  expect(saved?.status).toBe('approved');
});

test('운영진이 직접 올리기로 바꾸면 잠금을 가진 실행도 더 쓰지 못한다', async () => {
  const repo = firestorePublishRepo(db);
  await repo.claim('lock1', 'run-a', NOW);
  await db.doc('posts/lock1').update({ publishMode: 'manual' });
  await expect(
    repo.saveChannel('lock1', 'run-a', 'instagram', ig, later(1)),
  ).rejects.toBeInstanceOf(PublishAbortError);
});

test('채널 진행 상태를 저장하고 마무리하면 게시 완료와 주소를 쓰고 잠금을 푼다', async () => {
  const repo = firestorePublishRepo(db);
  expect(await repo.claim('lock1', 'run-a', NOW)).not.toBeNull();
  await repo.saveChannel('lock1', 'run-a', 'instagram', ig, later(1));
  expect((await db.doc('posts/lock1').get()).data()?.publish).toMatchObject({
    instagram: ig,
    threads: null,
  });
  await repo.saveChannel('lock1', 'run-a', 'threads', th, later(2));
  expect(await repo.finish('lock1', 'run-a')).toBe('posted');
  const saved = (await db.doc('posts/lock1').get()).data();
  expect(saved).toMatchObject({
    status: 'posted',
    publishedUrls: { instagram: ig.permalink, threads: th.permalink },
    publish: { lockedUntil: null, lockedBy: null },
  });
  expect(saved?.updatedAt).toEqual(expect.any(String));
});

test('작업 중에 운영진이 고친 채널 상태는 마무리가 덮어쓰지 않는다', async () => {
  const repo = firestorePublishRepo(db);
  await repo.claim('lock1', 'run-a', NOW);
  await repo.saveChannel('lock1', 'run-a', 'instagram', ig, later(1));
  const container = { ...th, state: 'container', mediaId: null, permalink: null } as const;
  await repo.saveChannel('lock1', 'run-a', 'threads', container, later(2));
  // 운영진이 글을 고쳤다(초안으로, 스레드 컨테이너는 예전 내용 표시).
  await db.doc('posts/lock1').update({
    status: 'draft',
    publishMode: null,
    'publish.threads': { ...container, stale: true },
  });
  expect(await repo.finish('lock1', 'run-a')).toBe('skipped');
  const saved = (await db.doc('posts/lock1').get()).data();
  expect(saved?.status).toBe('draft');
  expect(saved?.publish).toMatchObject({
    instagram: ig,
    threads: { ...container, stale: true },
    lockedUntil: null,
    lockedBy: null,
  });
});
