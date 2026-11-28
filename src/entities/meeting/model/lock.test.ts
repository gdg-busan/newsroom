import { expect, test } from 'vitest';
import { makeBlock } from './factories';
import { canEditBlock, LOCK_MS } from './lock';

test('다른 사람이 편집 중인 블록은 고칠 수 없다', () => {
  const b = makeBlock({ editingBy: 'a@gdg.dev', editingUntil: 1_000 + LOCK_MS });
  expect(canEditBlock(b, 'b@gdg.dev', 1_000)).toBe(false);
  expect(canEditBlock(b, 'a@gdg.dev', 1_000)).toBe(true);
});

test('편집자가 없는 블록은 누구나 고칠 수 있다', () => {
  expect(canEditBlock(makeBlock(), 'b@gdg.dev', 1_000)).toBe(true);
});

test('잠금 시간이 지나면 다른 사람도 고칠 수 있다', () => {
  const b = makeBlock({ editingBy: 'a@gdg.dev', editingUntil: 1_000 });
  expect(canEditBlock(b, 'b@gdg.dev', 1_001)).toBe(true);
});

test('만료 시각이 없는 잠금은 잠긴 것으로 보지 않는다', () => {
  const b = makeBlock({ editingBy: 'a@gdg.dev', editingUntil: null });
  expect(canEditBlock(b, 'b@gdg.dev', 1_000)).toBe(true);
});
