import { expect, test } from 'vitest';
import { DEFAULT_BANNED_PHRASES } from '@/entities/post';
import { DEFAULT_NEWS_DOMAINS } from '@/entities/settings';
import { fakeFirestore } from './fake-firestore';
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
