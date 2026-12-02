import { beforeEach, describe, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, samplePhotoContent } from '@/entities/post';
import { makeSurvey } from '@/entities/survey';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

const mocks = vi.hoisted(() => ({
  fs: null as unknown,
  render: vi.fn(async (_props: Record<string, unknown>) => Buffer.from([0xff, 0xd8, 0xff, 0xd9])),
}));
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => (mocks.fs as { db: unknown }).db,
}));
vi.mock('@/shared/config/env.server', () => ({
  cardSigningSecret: () => 'test-secret',
  appBaseUrl: () => 'https://news.example.test',
}));
vi.mock('@/entities/post/api/render-card.server', () => ({ renderCardJpeg: mocks.render }));

import { signCard } from '@/shared/lib/cards/sign.server';
import { GET } from './route';

const { id: _id, ...doc } = makePost();
const call = (slide: string, sig: string | null = signCard('p1', Number(slide), 'test-secret')) =>
  GET(new Request(`https://x.test/api/cards/p1/${slide}${sig === null ? '' : `?sig=${sig}`}`), {
    params: Promise.resolve({ postId: 'p1', slide }),
  });

const lastRender = () => mocks.render.mock.lastCall?.[0] as Record<string, unknown>;

beforeEach(() => {
  mocks.fs = fakeFirestore({ 'posts/p1': doc });
  mocks.render.mockClear();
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

describe('테마·틀·사실', () => {
  const {
    id: _e,
    cardTheme: _t,
    ...oldEvent
  } = makeEvent(
    {
      date: { value: '2026-12-12', confirmed: true },
      venue: { value: '가상홀', confirmed: false },
    },
    { ticketa: { eventId: 't1', registeredCount: 12, syncedAt: null } },
  );

  test('예전 글·예전 행사(layout·cardTheme 없음)도 위치와 기본 테마로 그린다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': doc, 'events/e1': oldEvent });
    expect((await call('0')).status).toBe(200);
    expect(lastRender()).toMatchObject({
      theme: 'buildWithAi',
      layout: 'cover',
      index: 0,
      total: 3,
    });
    await call('1');
    expect(lastRender().layout).toBe('body');
    await call('2');
    expect(lastRender().layout).toBe('cta');
  });

  test('행사 테마와 확정된 사실·신청 인원·설문 숫자를 넘긴다', async () => {
    mocks.fs = fakeFirestore({
      'posts/p1': doc,
      'events/e1': { ...oldEvent, cardTheme: 'devfest' },
      'surveys/e1': { ...makeSurvey() },
    });
    await call('0');
    const { theme, facts } = lastRender() as { theme: string; facts: Record<string, unknown> };
    expect(theme).toBe('devfest');
    expect(facts.dateLine).toBe('12월 12일 (토)');
    expect(facts.venue).toBeUndefined();
    expect(facts.stats).toEqual([
      { label: '설문 응답', value: '4' },
      { label: '만족도 / 5', value: '4.3' },
      { label: '재참여 의향', value: '75%' },
      { label: '신청', value: '12' },
    ]);
  });

  test('행사 없는 글은 기본 테마로 그린다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': { ...doc, kind: 'news', eventId: null, stage: null } });
    await call('0');
    expect(lastRender()).toMatchObject({ theme: 'buildWithAi', facts: { eventName: '빌더 노트' } });
  });
});

describe('사진 슬라이드', () => {
  const photoDoc = { ...doc, content: samplePhotoContent() };
  const jpeg = Buffer.from([0xff, 0xd8, 0x01, 0x02, 0xff, 0xd9]);
  const last = Buffer.from([0xff, 0xd8, 0x03, 0xff, 0xd9]);
  const photos = {
    'events/e1/photos/ph1/blob/full': { data: jpeg },
    'events/e1/photos/ph2/blob/full': { data: last },
  };

  test('사진 카드도 렌더러로 그리고 사진을 넘긴다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc, ...photos });
    const res = await call('1');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await res.arrayBuffer())).toEqual(Buffer.from([0xff, 0xd8, 0xff, 0xd9]));
    expect(lastRender()).toMatchObject({ layout: 'photo', photoJpeg: jpeg });
    expect(res.headers.get('cache-control')).toBe('private, max-age=0, no-store');
  });

  test('사진 표지는 첫 사진, 사진 마무리는 마지막 사진을 쓴다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc, ...photos });
    await call('0');
    expect(lastRender()).toMatchObject({ layout: 'photoCover', photoJpeg: jpeg });
    await call('3');
    expect(lastRender()).toMatchObject({ layout: 'photoClosing', photoJpeg: last });
  });

  test('사진 카드의 사진 문서가 없으면 404이다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc });
    expect((await call('2')).status).toBe(404);
  });

  test('표지·마무리의 사진이 지워졌으면 사진 없이 그린다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc });
    expect((await call('0')).status).toBe(200);
    expect(lastRender().photoJpeg).toBeUndefined();
  });

  test('여러 장 카드는 추가 사진도 순서대로 읽어 넘긴다', async () => {
    const content = samplePhotoContent();
    content.instagram.slides[1].extraPhotos = [
      { eventId: 'e1', photoId: 'ph2' },
      { eventId: 'e1', photoId: 'ph3' },
    ];
    const third = Buffer.from([0xff, 0xd8, 0x05, 0xff, 0xd9]);
    mocks.fs = fakeFirestore({
      'posts/p1': { ...doc, content },
      ...photos,
      'events/e1/photos/ph3/blob/full': { data: third },
    });
    expect((await call('1')).status).toBe(200);
    expect(lastRender()).toMatchObject({
      layout: 'photo',
      photoJpeg: jpeg,
      extraPhotoJpegs: [last, third],
    });
  });

  test('여러 장 카드의 추가 사진이 하나라도 없으면 404이다', async () => {
    const content = samplePhotoContent();
    content.instagram.slides[1].extraPhotos = [{ eventId: 'e1', photoId: 'ph3' }];
    mocks.fs = fakeFirestore({ 'posts/p1': { ...doc, content }, ...photos });
    expect((await call('1')).status).toBe(404);
  });

  test('카드에 그리지 않는 5번째 이후 사진은 읽지 않아 없어도 그린다', async () => {
    const content = samplePhotoContent();
    content.instagram.slides[1].extraPhotos = ['ph2', 'ph3', 'ph4', 'gone'].map((photoId) => ({
      eventId: 'e1',
      photoId,
    }));
    mocks.fs = fakeFirestore({
      'posts/p1': { ...doc, content },
      ...photos,
      'events/e1/photos/ph3/blob/full': { data: jpeg },
      'events/e1/photos/ph4/blob/full': { data: jpeg },
    });
    expect((await call('1')).status).toBe(200);
    expect(lastRender().extraPhotoJpegs).toHaveLength(3);
  });

  test('한 장 카드(예전 글)는 추가 사진 없이 그린다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc, ...photos });
    await call('1');
    expect(lastRender()).not.toHaveProperty('extraPhotoJpegs');
  });

  test('서명이 틀리면 사진도 403이다', async () => {
    mocks.fs = fakeFirestore({ 'posts/p1': photoDoc, ...photos });
    expect((await call('1', 'bad')).status).toBe(403);
  });
});
