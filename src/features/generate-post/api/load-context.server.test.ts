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
