import { expect, test } from 'vitest';
import { settingsSchema } from './schema';

test('월 한도 기본값은 100이다', () => {
  const s = settingsSchema.parse({ allowlist: [], bannedPhrases: [], newsDomains: [] });
  expect(s.monthlyCapUsd).toBe(100);
});
