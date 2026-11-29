import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import type { ColumnStat } from '@/entities/survey';
import { StatBar, StatBarGraphic } from './stat-bar';

afterEach(cleanup);

const stat = (over: Partial<ColumnStat> = {}): ColumnStat => ({
  header: '문항',
  category: 'content',
  n: 4,
  mean: 4,
  positiveRate: 0.5,
  buckets: { top: 1, positive: 1, rest: 2 },
  distribution: [],
  ...over,
});

test('막대 그림만 따로 그릴 수 있다(목록 행 없이)', () => {
  const { container } = render(<StatBarGraphic stat={stat()} compact />);
  expect(screen.getByRole('img', { name: '매우 긍정 1명, 긍정 1명, 보통 이하 2명' })).toBeTruthy();
  expect(container.querySelector('li')).toBeNull();
});

test('긍정률 값 앞에 화면 낭독용 라벨이 붙는다', () => {
  render(
    <ul>
      <StatBar stat={stat()} />
    </ul>,
  );
  expect(screen.getByText('긍정률')).toHaveClass('sr-only');
});

test('점수 분포 이름은 「2점 1명」, 글 값은 그대로 쓴다', () => {
  const dist = (vals: [string, number][]) =>
    stat({ buckets: null, distribution: vals.map(([value, count]) => ({ value, count })) });
  render(
    <StatBarGraphic
      stat={dist([
        ['2', 1],
        ['3', 2],
      ])}
    />,
  );
  expect(screen.getByRole('img', { name: '2점 1명, 3점 2명' })).toBeTruthy();
  cleanup();
  render(<StatBarGraphic stat={dist([['매우 쉬웠다', 3]])} />);
  expect(screen.getByRole('img', { name: '매우 쉬웠다 3명' })).toBeTruthy();
});

test('값이 다섯 개여도 막대 색이 모두 다르다', () => {
  const { container } = render(
    <StatBarGraphic
      stat={stat({
        buckets: null,
        distribution: ['1', '2', '3', '4', '5'].map((value) => ({ value, count: 1 })),
      })}
    />,
  );
  const tones = [...container.querySelectorAll('span')].map((s) => s.className.split(' ')[0]);
  expect(new Set(tones).size).toBe(5);
});

test('다섯째 구간은 흰 칸처럼 비어 보이지 않게 잉크 왼쪽 선이 있다', () => {
  const { container } = render(
    <StatBarGraphic
      stat={stat({
        buckets: null,
        distribution: ['1', '2', '3', '4', '5'].map((value) => ({ value, count: 1 })),
      })}
    />,
  );
  const fifth = container.querySelectorAll('span')[4];
  expect(fifth).toHaveClass('border-l', 'border-l-ink');
});
