import { expect, test } from 'vitest';
import { BODY_MAX_LINES, planBodyLayout } from './card-layout';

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
