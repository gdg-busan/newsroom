import { beforeEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';
import { fakeFirestore } from '@/features/generate-post/api/fake-firestore';

const mocks = vi.hoisted(() => ({ fs: null as unknown }));
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => (mocks.fs as { db: unknown }).db,
}));
vi.mock('@/shared/config/env.server', () => ({
  cardSigningSecret: () => 'test-secret',
  appBaseUrl: () => 'https://news.example.test',
}));
vi.mock('@/entities/post/api/render-card.server', () => ({
  renderCardJpeg: async () => Buffer.from([0xff, 0xd8, 0xff, 0xd9]),
}));

import { signCard } from '@/shared/lib/cards/sign.server';
import { GET } from './route';

const { id: _id, ...doc } = makePost();
const call = (slide: string, sig: string | null = signCard('p1', Number(slide), 'test-secret')) =>
  GET(new Request(`https://x.test/api/cards/p1/${slide}${sig === null ? '' : `?sig=${sig}`}`), {
    params: Promise.resolve({ postId: 'p1', slide }),
  });

beforeEach(() => {
  mocks.fs = fakeFirestore({ 'posts/p1': doc });
});

test('서명이 맞으면 JPEG를 돌려준다', async () => {
  const res = await call('0');
  expect(res.status).toBe(200);
  expect(res.headers.get('content-type')).toBe('image/jpeg');
  expect([...new Uint8Array(await res.arrayBuffer()).slice(0, 2)]).toEqual([0xff, 0xd8]);
});

test('서명이 없거나 틀리면 403이다', async () => {
  expect((await call('0', null)).status).toBe(403);
  expect((await call('0', 'bad')).status).toBe(403);
  expect((await call('1', signCard('p1', 0, 'test-secret'))).status).toBe(403);
});

test('범위 밖·정수가 아닌 슬라이드는 404이다', async () => {
  expect((await call('3')).status).toBe(404);
  expect((await call('-1')).status).toBe(404);
  expect((await call('abc')).status).toBe(404);
  expect((await call('1.5')).status).toBe(404);
});

test('글이 없거나 내용이 비어 있으면 404이다', async () => {
  mocks.fs = fakeFirestore({});
  expect((await call('0')).status).toBe(404);
  mocks.fs = fakeFirestore({ 'posts/p1': { ...doc, content: null } });
  expect((await call('0')).status).toBe(404);
});

test('게시 전에는 캐시하지 않고 게시 뒤에는 오래 캐시한다', async () => {
  expect((await call('0')).headers.get('cache-control')).toBe('private, max-age=0, no-store');
  mocks.fs = fakeFirestore({ 'posts/p1': { ...doc, status: 'posted' } });
  expect((await call('0')).headers.get('cache-control')).toBe(
    'public, max-age=31536000, immutable',
  );
});
