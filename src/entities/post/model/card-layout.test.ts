import { expect, test } from 'vitest';
import { allowedLayouts, BODY_MAX_LINES, planBodyLayout, slideLayout } from './card-layout';
import { accentOf, BRAND_CYCLE, CARD_COLORS } from './card-tokens';

test('짧은 문단은 그대로 둔다', () => {
  expect(planBodyLayout(['가나다', '라마바'])).toEqual([
    { text: '가나다', maxLines: BODY_MAX_LINES },
    { text: '라마바', maxLines: BODY_MAX_LINES - 1 },
  ]);
});

test('긴 문단이 예산을 넘기면 마지막 문단을 남은 줄로 줄이고 나머지는 버린다', () => {
  const plan = planBodyLayout(['가'.repeat(100), '나'.repeat(100), '다'.repeat(100)]);
  expect(plan.map((p) => p.text[0])).toEqual(['가', '나']);
  // 100자는 5줄, 남은 4줄로 줄인다.
  expect(plan.map((p) => p.maxLines)).toEqual([BODY_MAX_LINES, BODY_MAX_LINES - 5]);
});

test('줄 수 합계가 예산을 넘지 않는다', () => {
  const plan = planBodyLayout(['가'.repeat(500), '나'.repeat(500)]);
  expect(plan).toHaveLength(1);
  expect(plan[0].maxLines).toBe(BODY_MAX_LINES);
});

test('빈 문단은 건너뛴다', () => {
  expect(planBodyLayout(['', '가'])).toHaveLength(1);
});

const s = (layout?: Parameters<typeof slideLayout>[0]['layout']) => ({
  title: 't',
  body: 'b',
  alt: 'a',
  layout,
});

test('일반 글은 위치로 표지·본문·마무리를 정한다', () => {
  expect([0, 1, 2].map((i) => slideLayout(s(), i, 3, false))).toEqual(['cover', 'body', 'cta']);
  expect([0, 1, 2, 3, 4].map((i) => slideLayout(s(), i, 5, false))).toEqual([
    'cover',
    'body',
    'body',
    'body',
    'cta',
  ]);
});

test('사진 글은 사진 표지·사진·사진 마무리로 정한다', () => {
  const photo = { ...s(), photo: { eventId: 'e1', photoId: 'ph1' } };
  expect([s(), photo, photo, s()].map((sl, i) => slideLayout(sl, i, 4, true))).toEqual([
    'photoCover',
    'photo',
    'photo',
    'photoClosing',
  ]);
});

test('사진 글의 가운데 카드라도 사진이 없으면 본문이다', () => {
  expect(slideLayout(s(), 1, 4, true)).toBe('body');
});

test('layout이 있으면 위치와 상관없이 그 값을 쓴다', () => {
  expect(slideLayout(s('info'), 1, 3, false)).toBe('info');
  expect(slideLayout(s('dday'), 0, 3, false)).toBe('dday');
});

test('4색은 파랑·빨강·노랑·초록 순서로 돌고 토큰 값이다', () => {
  expect(BRAND_CYCLE).toEqual(['blue', 'red', 'yellow', 'green']);
  expect([0, 1, 2, 3, 4].map(accentOf)).toEqual(['blue', 'red', 'yellow', 'green', 'blue']);
  expect(CARD_COLORS.blue).toBe('#4285F4');
  expect(CARD_COLORS.ink).toBe('#202124');
});

test('글 종류·단계마다 쓸 수 있는 카드 틀이 다르다', () => {
  expect(allowedLayouts('event', 'recruitOpen')).toEqual(['cover', 'body', 'info', 'cta']);
  expect(allowedLayouts('event', 'countdown')).toEqual(['dday', 'body', 'cta']);
  expect(allowedLayouts('event', 'review')).toEqual(['cover', 'body', 'cta']);
  for (const kind of ['news', 'recruit', 'teamIntro', 'notice'] as const)
    expect(allowedLayouts(kind)).toEqual(['cover', 'body', 'cta']);
});
