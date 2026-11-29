import { expect, test } from 'vitest';
import { settingsSchema } from './schema';

test('월 한도 기본값은 100이다', () => {
  const s = settingsSchema.parse({ allowlist: [], bannedPhrases: [], newsDomains: [] });
  expect(s.monthlyCapUsd).toBe(100);
});

test('Claude 모델 설정이 없는 예전 문서는 기본값으로 읽는다', () => {
  const s = settingsSchema.parse({ allowlist: [], bannedPhrases: [], newsDomains: [] });
  expect(s.claudeModels).toEqual({ default: null, byKind: {} });
});
