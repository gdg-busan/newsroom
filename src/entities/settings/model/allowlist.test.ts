import { expect, test } from 'vitest';
import { canRemoveFromAllowlist, normalizeAllowlist } from './allowlist';

test('쉼표·줄바꿈으로 나누고 소문자로 바꾸며 공백·중복을 없앤다', () => {
  expect(normalizeAllowlist(' A@example.com, a@example.com\nb@example.com ')).toEqual([
    'a@example.com',
    'b@example.com',
  ]);
  expect(normalizeAllowlist(' ,\n ')).toEqual([]);
});

test('본인 계정은 지울 수 없다', () => {
  expect(
    canRemoveFromAllowlist(['a@example.com', 'b@example.com'], 'a@example.com', 'a@example.com'),
  ).toBe(false);
});

test('마지막 한 명은 지울 수 없다', () => {
  expect(canRemoveFromAllowlist(['b@example.com'], 'b@example.com', 'a@example.com')).toBe(false);
});

test('다른 사람은 남는 사람이 있으면 지울 수 있다', () => {
  expect(
    canRemoveFromAllowlist(['a@example.com', 'b@example.com'], 'b@example.com', 'a@example.com'),
  ).toBe(true);
});

test('본인 이메일 대소문자가 달라도 본인으로 본다', () => {
  expect(
    canRemoveFromAllowlist(['a@example.com', 'b@example.com'], 'a@example.com', 'A@Example.com'),
  ).toBe(false);
});
