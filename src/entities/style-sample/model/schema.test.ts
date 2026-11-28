import { expect, test } from 'vitest';
import { STYLE_SAMPLE_MAX_CHARS, styleSampleSchema } from './schema';

test('본문은 4000자까지만 받는다', () => {
  const base = { id: 's', channel: 'threads' as const };
  expect(STYLE_SAMPLE_MAX_CHARS).toBe(4000);
  expect(styleSampleSchema.safeParse({ ...base, text: 'a'.repeat(4000) }).success).toBe(true);
  expect(styleSampleSchema.safeParse({ ...base, text: 'a'.repeat(4001) }).success).toBe(false);
});
