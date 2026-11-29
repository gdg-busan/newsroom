import { beforeEach, describe, expect, test, vi } from 'vitest';
import { makePost, samplePhotoContent } from '@/entities/post';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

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

describe('사진 슬라이드', () => {
  const photoDoc = { ...doc, content: samplePhotoContent() };
  const jpeg = Buffer.from([0xff, 0xd8, 0x01, 0x02, 0xff, 0xd9]);

  test('사진 원본 JPEG를 그대로 돌려준다', async () => {
    mocks.fs = fakeFirestore({
      'posts/p1': photoDoc,
      'events/e1/photos/ph1/blob/full': { data: jpeg },
    });
    const res = await call('1');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await res.arrayBuffer())).toEqual(jpeg);
    expect(res.headers.get('cache-control')).toBe('private, max-age=0, no-store');
  });

  test('사진 문서가 없으면 404이다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc });
    expect((await call('2')).status).toBe(404);
  });

  test('서명이 틀리면 사진도 403이다', async () => {
    mocks.fs = fakeFirestore({
      'posts/p1': photoDoc,
      'events/e1/photos/ph1/blob/full': { data: jpeg },
    });
    expect((await call('1', 'bad')).status).toBe(403);
  });
});
