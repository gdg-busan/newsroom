import sharp from 'sharp';
import { expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makePost, sampleContent } from '@/entities/post';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';

const gen = vi.hoisted(() => ({ generatePost: vi.fn() }));
vi.mock('./pipeline.server', () => gen);

import { runGeneration } from './run-generation.server';

const setup = (post = {}) => {
  const { id: _e, ...event } = makeEvent(
    { date: { value: '2026-11-21', confirmed: true } },
    { purpose: '목적' },
  );
  const { id: _p, ...base } = makePost({ status: 'generating', ...post });
  const f = fakeFirestore({
    'posts/p1': base,
    'events/e1': event,
    'styleSamples/s1': { channel: 'threads', text: '샘플' },
    'config/settings': { bannedPhrases: ['혁신적'] },
  });
  return { ...f, run: () => runGeneration('p1', { db: f.db as never, caller: {} as never }) };
};

test('성공하면 draft와 content를 저장한다', async () => {
  const content = { ...sampleContent(), threads: { text: '새 글' } };
  gen.generatePost.mockResolvedValue({ content, issues: ['문제'] });
  const { store, run } = setup();
  await run();
  expect(store.get('posts/p1')).toMatchObject({
    status: 'draft',
    content,
    issues: ['문제'],
    usedFields: ['date'],
    error: null,
    generationStartedAt: null,
  });
  const input = gen.generatePost.mock.calls[0][1];
  expect(store.get('posts/p1')).toMatchObject({
    checkContext: { info: input.info, sources: input.sources, material: input.material },
  });
  expect(input).toMatchObject({
    kind: 'event',
    stage: 'recruitOpen',
    stageOrTopic: '모집 오픈',
    info: { date: '2026-11-21' },
    bannedPhrases: ['혁신적'],
    styleSamples: [{ id: 's1', channel: 'threads', text: '샘플' }],
  });
});

test('캡션 이모지 한도는 인스타그램 문체 샘플로 정해 검사와 검사 재료에 쓴다', async () => {
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = setup();
  store.set('styleSamples/s2', { channel: 'instagram', text: '모임 🎉🚀' });
  store.set('styleSamples/s3', { channel: 'threads', text: '🎉🎉🎉🎉🎉' });
  await run();
  expect(gen.generatePost.mock.calls.at(-1)?.[1].maxEmoji).toBe(2);
  expect(store.get('posts/p1')?.checkContext).toMatchObject({ maxEmoji: 2 });
});

test('거부되면 기존 content를 두고 failed로 바꾼다', async () => {
  gen.generatePost.mockRejectedValue(new ClaudeRefusalError('원문'));
  const { store, run } = setup();
  await run();
  const saved = store.get('posts/p1');
  expect(saved).toMatchObject({ status: 'failed', content: sampleContent() });
  expect(saved?.error).toEqual(expect.any(String));
  expect(saved?.error).not.toContain('원문');
});

test('한도 초과 사유를 쓴다', async () => {
  gen.generatePost.mockRejectedValue(new BudgetExceededError('x'));
  const { store, run } = setup();
  await run();
  expect(store.get('posts/p1')?.error).toBe('이번 달 Claude 사용 한도에 도달했습니다');
});

test.each([new ClaudeFormatError('x'), new ClaudeContinuationLimitError('x')])(
  '형식·이어쓰기 한도 오류도 failed로 기록한다',
  async (err) => {
    gen.generatePost.mockRejectedValue(err);
    const { store, run } = setup();
    await run();
    expect(store.get('posts/p1')).toMatchObject({ status: 'failed', content: sampleContent() });
  },
);

test('알 수 없는 오류는 failed로 기록하고 다시 던진다', async () => {
  gen.generatePost.mockRejectedValue(new Error('boom'));
  const { store, run } = setup();
  await expect(run()).rejects.toThrow('boom');
  expect(store.get('posts/p1')).toMatchObject({ status: 'failed' });
  expect(store.get('posts/p1')?.error).not.toContain('boom');
});

test('글 문서가 손상돼도 failed로 기록하고 다시 던진다', async () => {
  const { store, run } = setup();
  store.set('posts/p1', { status: 'generating', kind: 'bad' });
  await expect(run()).rejects.toThrow();
  expect(store.get('posts/p1')).toMatchObject({ status: 'failed', generationStartedAt: null });
});

test('생성 중 글이 지워졌으면(NOT_FOUND) 던지지 않고 마친다', async () => {
  gen.generatePost.mockRejectedValue(new Error('알 수 없는 오류'));
  const { db, run } = setup();
  const doc = db.doc;
  db.doc = (path: string) => {
    const r = doc(path);
    return path === 'posts/p1'
      ? { ...r, update: async () => Promise.reject(Object.assign(new Error('x'), { code: 5 })) }
      : r;
  };
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await expect(run()).resolves.toBeUndefined();
  expect(log).toHaveBeenCalledWith(expect.stringContaining('p1'));
  log.mockRestore();
});

test('메모 글은 행사 없이 메모를 재료로 만들고, 검사 재료에 메모를 남긴다', async () => {
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = setup({
    kind: 'teamIntro',
    eventId: null,
    stage: null,
    memo: '김예시: 백엔드 운영진',
    instruction: '밝게',
  });
  store.delete('events/e1');
  await run();
  expect(gen.generatePost.mock.calls[0][1]).toMatchObject({
    kind: 'teamIntro',
    stageOrTopic: '운영진 소개',
    material: '김예시: 백엔드 운영진',
    memo: '김예시: 백엔드 운영진',
    instruction: '밝게',
    info: {},
    sources: [],
  });
  expect(store.get('posts/p1')).toMatchObject({
    status: 'draft',
    checkContext: {
      info: {},
      sources: [],
      material: '김예시: 백엔드 운영진',
      memo: '김예시: 백엔드 운영진',
    },
  });
});

test('기술 소식 글은 소식 작업(runNews)에 넘기고, 고를 소식이 없으면 failed로 둔다', async () => {
  gen.generatePost.mockClear();
  const { store, db } = setup({ kind: 'news', eventId: null, stage: null });
  const runNews = vi.fn(async () => 'skipped-no-topic' as const);
  await runGeneration('p1', { db: db as never, caller: {} as never, runNews });
  expect(runNews).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1', kind: 'news' }));
  expect(gen.generatePost).not.toHaveBeenCalled();
  expect(store.get('posts/p1')).toMatchObject({
    status: 'failed',
    error: '소개할 만한 기술 소식을 찾지 못했습니다',
  });
});

test('주제를 적은 기술 소식은 주제를 소식 작업에 넘기고, 못 찾으면 주제를 바꾸라고 알린다', async () => {
  const { store, db } = setup({
    kind: 'news',
    eventId: null,
    stage: null,
    topic: '피클앱 내 미니앱',
  });
  const runNews = vi.fn(async () => 'skipped-no-topic' as const);
  await runGeneration('p1', { db: db as never, caller: {} as never, runNews });
  expect(runNews).toHaveBeenCalledWith(expect.objectContaining({ topic: '피클앱 내 미니앱' }));
  expect(store.get('posts/p1')).toMatchObject({
    status: 'failed',
    error:
      '적은 주제로 원문을 찾지 못했습니다. 주제를 바꾸거나 주제 칸에 원문 링크를 함께 적어 주세요',
  });
});

const photoDoc = (selectedOrder: number | null, usedByPostId: string | null = null) => ({
  thumb: new Uint8Array([1]),
  width: 1080,
  height: 1350,
  size: 1,
  uploadedAt: '2026-11-28T10:00:00.000Z',
  uploadedBy: 'u1',
  selectedOrder,
  usedByPostId,
});

const reviewSetup = async () => {
  const jpeg = await sharp({
    create: { width: 1080, height: 1350, channels: 3, background: '#888888' },
  })
    .jpeg()
    .toBuffer();
  const f = setup({ stage: 'review' });
  f.store.set('events/e1', {
    ...f.store.get('events/e1'),
    retro: '회고',
    review: { albumUrl: 'https://photos.example.com/a', sheetUrl: '' },
  });
  const photos = {
    // ph1은 이 글이 쓰던 사진(다시 만들기), ph2는 새로 고른 사진
    ph1: photoDoc(2, 'p1'),
    ph2: photoDoc(1),
    ph3: photoDoc(null),
    // 이 글에서 뺀 사진은 지우고, 다른 글이 쓰는 사진은 남긴다
    ph4: photoDoc(null, 'p1'),
    ph5: photoDoc(null, 'other'),
  };
  for (const [id, d] of Object.entries(photos)) {
    f.store.set(`events/e1/photos/${id}`, d);
    f.store.set(`events/e1/photos/${id}/blob/full`, { data: jpeg });
  }
  return f;
};

test('후기 글은 고른 사진을 순서대로 줄여 넘기고, 고른 사진에 글을 기록하고 쓰지 않는 사진을 지운다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  await run();
  const input = gen.generatePost.mock.calls[0][1];
  expect(input.photos.map((p: { ref: { photoId: string } }) => p.ref)).toEqual([
    { eventId: 'e1', photoId: 'ph2' },
    { eventId: 'e1', photoId: 'ph1' },
  ]);
  const meta = await sharp(Buffer.from(input.photos[0].jpegBase64, 'base64')).metadata();
  expect(meta).toMatchObject({ format: 'jpeg', width: 540 });
  expect(input.material).toContain('앨범 링크: https://photos.example.com/a');
  expect(input.allowedUrls).toEqual(['https://photos.example.com/a']);
  expect(store.get('posts/p1')?.checkContext).toMatchObject({
    allowedUrls: ['https://photos.example.com/a'],
  });
  expect(store.get('events/e1/photos/ph1')).toMatchObject({ usedByPostId: 'p1', selectedOrder: 2 });
  expect(store.get('events/e1/photos/ph2')).toMatchObject({ usedByPostId: 'p1', selectedOrder: 1 });
  for (const id of ['ph3', 'ph4']) {
    expect(store.has(`events/e1/photos/${id}`)).toBe(false);
    expect(store.has(`events/e1/photos/${id}/blob/full`)).toBe(false);
  }
  expect(store.has('events/e1/photos/ph5')).toBe(true);
  expect(store.has('events/e1/photos/ph1/blob/full')).toBe(true);
});

test('생성하는 동안 새로 고른 사진은 지우지 않는다', async () => {
  gen.generatePost.mockClear();
  const f = await reviewSetup();
  // 생성 중에 운영진이 안 골랐던 사진(ph3)과 이 글에서 뺐던 사진(ph4)을 다시 고른다.
  gen.generatePost.mockImplementation(async () => {
    f.store.set('events/e1/photos/ph3', {
      ...f.store.get('events/e1/photos/ph3'),
      selectedOrder: 3,
    });
    f.store.set('events/e1/photos/ph4', {
      ...f.store.get('events/e1/photos/ph4'),
      selectedOrder: 4,
    });
    return { content: sampleContent(), issues: [] };
  });
  await f.run();
  for (const id of ['ph3', 'ph4']) {
    expect(f.store.get(`events/e1/photos/${id}`)).toMatchObject({
      selectedOrder: expect.any(Number),
    });
    expect(f.store.has(`events/e1/photos/${id}/blob/full`)).toBe(true);
  }
  gen.generatePost.mockReset();
});

test('고른 사진이 없으면 사진 없이 만들고 아무 사진도 지우지 않는다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  for (const id of ['ph1', 'ph2'])
    store.set(`events/e1/photos/${id}`, {
      ...store.get(`events/e1/photos/${id}`),
      selectedOrder: null,
    });
  await run();
  expect(gen.generatePost.mock.calls[0][1].photos).toBeUndefined();
  expect(store.has('events/e1/photos/ph3')).toBe(true);
});

test('고른 사진은 앞에서부터 8장까지만 쓴다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  const blob = store.get('events/e1/photos/ph1/blob/full');
  for (let i = 1; i <= 9; i++) {
    store.set(`events/e1/photos/n${i}`, photoDoc(10 + i));
    store.set(`events/e1/photos/n${i}/blob/full`, blob as Record<string, unknown>);
  }
  await run();
  const refs = gen.generatePost.mock.calls[0][1].photos.map(
    (p: { ref: { photoId: string } }) => p.ref.photoId,
  );
  expect(refs).toEqual(['ph2', 'ph1', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6']);
  expect(store.get('events/e1/photos/n7')).toMatchObject({ usedByPostId: null });
});

const setCardSizes = (store: Map<string, Record<string, unknown>>, photoCardSizes: number[]) => {
  const event = store.get('events/e1') as { review: Record<string, unknown> };
  store.set('events/e1', { ...event, review: { ...event.review, photoCardSizes } });
};

test('행사의 사진 카드 묶음대로 카드 장수를 넘긴다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  setCardSizes(store, [2]);
  await run();
  const input = gen.generatePost.mock.calls[0][1];
  expect(input.photos.map((p: { ref: { photoId: string } }) => p.ref.photoId)).toEqual([
    'ph2',
    'ph1',
  ]);
  expect(input.photoCards).toEqual([2]);
});

test('묶음을 적용한 사진 카드가 8장을 넘으면 앞 8장의 사진만 쓴다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  setCardSizes(store, [2]);
  const blob = store.get('events/e1/photos/ph1/blob/full');
  for (let i = 1; i <= 9; i++) {
    store.set(`events/e1/photos/n${i}`, photoDoc(10 + i));
    store.set(`events/e1/photos/n${i}/blob/full`, blob as Record<string, unknown>);
  }
  await run();
  const input = gen.generatePost.mock.calls[0][1];
  // 카드: [ph2,ph1], n1 … n9 한 장씩 → 10장 중 앞 8장(사진 9장)
  expect(input.photos.map((p: { ref: { photoId: string } }) => p.ref.photoId)).toEqual([
    'ph2',
    'ph1',
    'n1',
    'n2',
    'n3',
    'n4',
    'n5',
    'n6',
    'n7',
  ]);
  expect(input.photoCards).toEqual([2, 1, 1, 1, 1, 1, 1, 1]);
  expect(store.get('events/e1/photos/n7')).toMatchObject({ usedByPostId: 'p1' });
  expect(store.get('events/e1/photos/n8')).toMatchObject({ usedByPostId: null });
});

test('사진 카드 8장을 채우면 뒤 사진의 원본은 읽지 않는다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  setCardSizes(store, [2]);
  const blob = store.get('events/e1/photos/ph1/blob/full');
  for (let i = 1; i <= 9; i++) {
    store.set(`events/e1/photos/n${i}`, photoDoc(10 + i));
    // 카드: [ph2,ph1], n1 … n9 한 장씩. 9번째 카드(n8)부터는 읽으면 줄이기가 실패하는 원본이다.
    store.set(
      `events/e1/photos/n${i}/blob/full`,
      i >= 8 ? { data: Buffer.from('not a jpeg') } : (blob as Record<string, unknown>),
    );
  }
  await run();
  expect(store.get('posts/p1')).not.toMatchObject({ status: 'failed' });
  expect(gen.generatePost.mock.calls[0][1].photoCards).toEqual([2, 1, 1, 1, 1, 1, 1, 1]);
});

test('원본이 없는 고른 사진은 빼고 이 글에 쓴다고 적지 않는다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  store.delete('events/e1/photos/ph2/blob/full');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await run();
  log.mockRestore();
  expect(
    gen.generatePost.mock.calls[0][1].photos.map(
      (p: { ref: { photoId: string } }) => p.ref.photoId,
    ),
  ).toEqual(['ph1']);
  expect(store.get('events/e1/photos/ph2')).toMatchObject({ usedByPostId: null });
});

test('원본이 없는 사진이 있어도 나머지 사진은 정한 카드 묶음에 그대로 남는다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  setCardSizes(store, [1, 2]);
  store.set('events/e1/photos/n1', photoDoc(3));
  store.set(
    'events/e1/photos/n1/blob/full',
    store.get('events/e1/photos/ph1/blob/full') as Record<string, unknown>,
  );
  // 카드: [ph2], [ph1, n1]. ph2 원본이 없으면 첫 카드가 비어 빠지고 두 번째 카드는 그대로 2장이다.
  store.delete('events/e1/photos/ph2/blob/full');
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  await run();
  log.mockRestore();
  const input = gen.generatePost.mock.calls[0][1];
  expect(input.photos.map((p: { ref: { photoId: string } }) => p.ref.photoId)).toEqual([
    'ph1',
    'n1',
  ]);
  expect(input.photoCards).toEqual([2]);
});

test('다시 만들기가 실패하면 사진을 지우지 않는다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockRejectedValue(new ClaudeRefusalError('x'));
  const { store, run } = await reviewSetup();
  await run();
  expect(store.get('posts/p1')).toMatchObject({ status: 'failed' });
  for (const id of ['ph3', 'ph4']) {
    expect(store.has(`events/e1/photos/${id}`)).toBe(true);
    expect(store.has(`events/e1/photos/${id}/blob/full`)).toBe(true);
  }
});

test('다시 만들면 되돌릴 이전 내용을 비워 지운 사진을 되살리지 않는다', async () => {
  gen.generatePost.mockClear();
  gen.generatePost.mockResolvedValue({ content: sampleContent(), issues: [] });
  const { store, run } = await reviewSetup();
  const old = sampleContent();
  old.instagram.slides = [
    ...old.instagram.slides,
    { title: '', body: '', alt: '사진', photo: { eventId: 'e1', photoId: 'ph4' } },
  ];
  store.set('posts/p1', { ...store.get('posts/p1'), previousContent: old });
  await run();
  expect(store.has('events/e1/photos/ph4')).toBe(false);
  expect(store.get('posts/p1')?.previousContent).toBeNull();
});

test('새 글이 쓰는 사진은 고른 상태가 아니어도 지우지 않는다', async () => {
  gen.generatePost.mockClear();
  const content = sampleContent();
  content.instagram.slides = [
    ...content.instagram.slides,
    { title: '', body: '', alt: '사진', photo: { eventId: 'e1', photoId: 'ph4' } },
  ];
  gen.generatePost.mockResolvedValue({ content, issues: [] });
  const { store, run } = await reviewSetup();
  await run();
  expect(store.has('events/e1/photos/ph4')).toBe(true);
  expect(store.has('events/e1/photos/ph3')).toBe(false);
});
