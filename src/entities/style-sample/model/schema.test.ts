import { expect, test } from 'vitest';
import { styleSampleSchema } from './schema';

test('저장 스키마는 길이를 막지 않는다(제한은 설정의 한도로)', () => {
  expect(
    styleSampleSchema.safeParse({ id: 's', channel: 'threads', text: 'a'.repeat(5000) }).success,
  ).toBe(true);
});
