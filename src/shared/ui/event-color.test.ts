import { expect, test } from 'vitest';
import { EVENT_COLORS, EVENT_TONES, NEWS_COLOR } from './event-color';

test('행사 색 4가지마다 진한·밝은·연한 톤이 있다', () => {
  expect(Object.keys(EVENT_TONES)).toEqual([...EVENT_COLORS]);
  expect(EVENT_TONES.blue).toEqual({ core: '#4285F4', halftone: '#57CAFF', pastel: '#C3ECF6' });
  expect(EVENT_TONES.red.pastel).toBe('#F8D8D8');
});
test('빌더 노트 색은 Green이다', () => {
  expect(NEWS_COLOR).toBe('green');
});
