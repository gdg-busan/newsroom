import { expect, test } from 'vitest';
import { systemPrompt } from './prompts';

test('메모 글을 고칠 때도 메모 규칙을 넣고, 운영진 소개는 메모 밖 개인정보를 막는다', () => {
  const base = { styleSamples: [], bannedPhrases: [] };
  expect(systemPrompt({ ...base, kind: 'notice' })).toContain('메모에 없는 사실은 쓰지 않습니다');
  const intro = systemPrompt({ ...base, kind: 'teamIntro' });
  expect(intro).toContain('메모에 없는 개인정보는 쓰지 않');
  expect(systemPrompt({ ...base, kind: 'event' })).not.toContain('사실 메모');
});
