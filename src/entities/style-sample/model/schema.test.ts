import { expect, test } from 'vitest';
import { STYLE_SAMPLE_MAX_CHARS, styleSampleSchema } from './schema';

test('저장 스키마는 길이를 막지 않는다(제한은 폼에서)', () => {
  expect(STYLE_SAMPLE_MAX_CHARS).toBe(4000);
  expect(
    styleSampleSchema.safeParse({ id: 's', channel: 'threads', text: 'a'.repeat(5000) }).success,
  ).toBe(true);
});
