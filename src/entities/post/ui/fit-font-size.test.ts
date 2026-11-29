import { expect, test } from 'vitest';
import { fitFontSize } from './fit-font-size';

const steps = [
  [8, 150],
  [16, 110],
  [30, 80],
] as const;

test('글자 수가 단계 한도 이하이면 그 단계 크기를 쓴다', () => {
  expect(fitFontSize('가'.repeat(8), steps)).toBe(150);
  expect(fitFontSize('가'.repeat(9), steps)).toBe(110);
  expect(fitFontSize('가'.repeat(16), steps)).toBe(110);
  expect(fitFontSize('가'.repeat(17), steps)).toBe(80);
});

test('마지막 단계보다 길면 가장 작은 크기를 쓴다', () => {
  expect(fitFontSize('가'.repeat(200), steps)).toBe(80);
});

test('빈 글자는 가장 큰 크기다', () => {
  expect(fitFontSize('', steps)).toBe(150);
});
