import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/shared/config/env.server', () => ({
  cardSigningSecret: () => 'test-secret',
  appBaseUrl: () => 'https://news.example.test',
}));

import { cardUrl, signCard, verifyCard } from './sign.server';

beforeEach(() => vi.clearAllMocks());

test('서명을 만들고 같은 값으로 검증한다', () => {
  const sig = signCard('p1', 0, 's');
  expect(verifyCard('p1', 0, sig, 's')).toBe(true);
});

test('다른 슬라이드·글·비밀값이면 거짓이다', () => {
  const sig = signCard('p1', 0, 's');
  expect(verifyCard('p1', 1, sig, 's')).toBe(false);
  expect(verifyCard('p2', 0, sig, 's')).toBe(false);
  expect(verifyCard('p1', 0, sig, 'other')).toBe(false);
});

test('길이가 다르거나 비어 있는 서명도 던지지 않고 거짓이다', () => {
  expect(verifyCard('p1', 0, '', 's')).toBe(false);
  expect(verifyCard('p1', 0, 'abc', 's')).toBe(false);
  expect(verifyCard('p1', 0, 'z'.repeat(200), 's')).toBe(false);
});

test('cardUrl은 기준 주소와 서명을 붙인다', () => {
  const url = new URL(cardUrl('p1', 2));
  expect(url.origin).toBe('https://news.example.test');
  expect(url.pathname).toBe('/api/cards/p1/2');
  expect(verifyCard('p1', 2, url.searchParams.get('sig') ?? '', 'test-secret')).toBe(true);
});
