import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { contrastRatio } from '@/shared/lib/a11y';
import { EVENT_TONES } from './event-color';
import { STATUS_STYLE, TOKENS } from './tokens';

test('대비는 WCAG 2 공식으로 계산한다', () => {
  expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBe(1);
  expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
});
test('글자 토큰은 바탕 대비 4.5:1 이상이다', () => {
  for (const fg of [TOKENS.ink, TOKENS.muted]) {
    expect(contrastRatio(fg, TOKENS.paper)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(fg, TOKENS.sheet)).toBeGreaterThanOrEqual(4.5);
  }
  expect(contrastRatio(TOKENS.error, TOKENS.paper)).toBeGreaterThanOrEqual(4.5);
});
test('입력 경계와 포커스는 바탕 대비 3:1 이상이다', () => {
  expect(contrastRatio(TOKENS.border, TOKENS.paper)).toBeGreaterThanOrEqual(3);
  expect(contrastRatio(TOKENS.focus, TOKENS.paper)).toBeGreaterThanOrEqual(3);
});
test('모든 상태 표시 글자는 바탕 대비 4.5:1 이상이다', () => {
  for (const s of Object.values(STATUS_STYLE))
    expect(contrastRatio(s.fg, s.bg)).toBeGreaterThanOrEqual(4.5);
});
test('행사 연한 톤 위 잉크 글자는 4.5:1 이상이다', () => {
  for (const t of Object.values(EVENT_TONES))
    expect(contrastRatio(TOKENS.ink, t.pastel)).toBeGreaterThanOrEqual(4.5);
});

test('차분한 작업 도구 색 값', () => {
  expect(TOKENS).toMatchObject({
    paper: '#F7F7F8',
    sheet: '#FFFFFF',
    ink: '#18181B',
    muted: '#52525B',
    line: '#E4E4E7',
    border: '#8A8A93',
    hover: '#F4F4F5',
  });
});

test('globals.css의 @theme 색 변수는 TOKENS와 같은 값이다', () => {
  const css = readFileSync('app/globals.css', 'utf8');
  for (const [name, hex] of Object.entries(TOKENS)) {
    const match = css.match(new RegExp(`--color-${name}:\\s*(#[0-9a-fA-F]{6});`));
    expect(match?.[1].toUpperCase(), name).toBe(hex);
  }
});
