import { expect, test, vi } from 'vitest';
import { DEFAULT_BANNED_PHRASES } from '@/entities/post';
import { DEFAULT_NEWS_DOMAINS } from '@/entities/settings';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { loadGenerationContext } from './load-context.server';

test('설정이 있으면 그 값을, 문체 샘플은 파싱해서 돌려준다', async () => {
  const { db } = fakeFirestore({
    'styleSamples/s1': { channel: 'threads', text: '샘플' },
    'config/settings': { bannedPhrases: ['혁신적'], newsDomains: ['blog.google'] },
  });
  const ctx = await loadGenerationContext(db as never);
  expect(ctx.bannedPhrases).toEqual(['혁신적']);
  expect(ctx.newsDomains).toEqual(['blog.google']);
  expect(ctx.styleSamples).toMatchObject([{ id: 's1', text: '샘플' }]);
});
test('설정이 없거나 배열이 비어 있으면 기본값을 쓴다', async () => {
  for (const settings of [undefined, { bannedPhrases: [], newsDomains: [] }]) {
    const { db } = fakeFirestore(settings ? { 'config/settings': settings } : {});
    const ctx = await loadGenerationContext(db as never);
    expect(ctx.bannedPhrases).toEqual(DEFAULT_BANNED_PHRASES);
    expect(ctx.newsDomains).toEqual(DEFAULT_NEWS_DOMAINS);
  }
});

test('문체 샘플은 채널마다 최신 5개만 쓴다', async () => {
  const docs: Record<string, Record<string, unknown>> = {};
  for (let i = 1; i <= 7; i++) {
    docs[`styleSamples/t${i}`] = {
      channel: 'threads',
      text: `t${i}`,
      createdAt: `2026-11-0${i}T00:00:00+09:00`,
    };
  }
  docs['styleSamples/i1'] = { channel: 'instagram', text: 'i1' }; // createdAt 없는 예전 문서
  const { db } = fakeFirestore(docs);
  const { styleSamples } = await loadGenerationContext(db as never);
  const threads = styleSamples.filter((s) => s.channel === 'threads').map((s) => s.id);
  expect(threads).toEqual(['t7', 't6', 't5', 't4', 't3']);
  expect(styleSamples.filter((s) => s.channel === 'instagram')).toHaveLength(1);
});

test('저장된 샘플이 4000자를 넘어도 읽고 4000자로 자른다', async () => {
  const { db } = fakeFirestore({
    'styleSamples/s1': { channel: 'threads', text: '가'.repeat(5000) },
  });
  const { styleSamples } = await loadGenerationContext(db as never);
  expect(styleSamples[0].text).toHaveLength(4000);
});

test('형식이 깨진 샘플 문서 하나는 건너뛰고 나머지를 읽는다', async () => {
  const { db } = fakeFirestore({
    'styleSamples/bad': { channel: 'facebook', text: 'x' },
    'styleSamples/ok': { channel: 'threads', text: '정상' },
  });
  const log = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const { styleSamples } = await loadGenerationContext(db as never);
  expect(styleSamples.map((s) => s.id)).toEqual(['ok']);
  expect(log).toHaveBeenCalledWith(expect.stringContaining('bad'));
  expect(log.mock.calls.flat().join()).not.toContain('facebook');
  log.mockRestore();
});

test('설정의 문체 샘플 한도로 저장된 긴 샘플을 자르고 채널별 개수를 줄인다', async () => {
  const docs: Record<string, Record<string, unknown>> = {
    'config/settings': { limits: { styleSampleMaxChars: 1000, styleSamplesPerChannel: 2 } },
    'styleSamples/long': { channel: 'instagram', text: '가'.repeat(3000) },
  };
  for (let i = 1; i <= 4; i++) {
    docs[`styleSamples/t${i}`] = {
      channel: 'threads',
      text: `t${i}`,
      createdAt: `2026-11-0${i}T00:00:00+09:00`,
    };
  }
  const { db } = fakeFirestore(docs);
  const { styleSamples, limits } = await loadGenerationContext(db as never);
  expect(styleSamples.find((s) => s.id === 'long')?.text).toHaveLength(1000);
  expect(styleSamples.filter((s) => s.channel === 'threads').map((s) => s.id)).toEqual([
    't4',
    't3',
  ]);
  expect(limits.reviseInstructionMaxChars).toBe(500);
});

test('범위 밖 한도는 기본값으로 읽는다', async () => {
  const { db } = fakeFirestore({
    'config/settings': { limits: { styleSampleMaxChars: 5, styleSamplesPerChannel: 99 } },
    'styleSamples/s1': { channel: 'threads', text: '가'.repeat(5000) },
  });
  const { styleSamples } = await loadGenerationContext(db as never);
  expect(styleSamples[0].text).toHaveLength(4000);
});
