import type { ColumnStat } from '@/entities/survey';

// 값이 다섯 개까지 이웃한 막대의 색이 모두 다르다.
const DISTRIBUTION_TONES = [
  'bg-ink',
  'bg-muted',
  'bg-border',
  'bg-line',
  'bg-sheet border-l border-l-ink',
];

export const percent = (rate: number | null) =>
  rate === null ? '—' : `${(rate * 100).toFixed(1)}%`;

const valueLabel = (value: string) => (/^\d+$/.test(value) ? `${value}점` : value);

function partsOf(stat: ColumnStat) {
  return stat.buckets
    ? [
        { label: '매우 긍정', count: stat.buckets.top, tone: 'bg-ink' },
        { label: '긍정', count: stat.buckets.positive, tone: 'bg-muted' },
        { label: '보통 이하', count: stat.buckets.rest, tone: 'bg-line' },
      ]
    : stat.distribution.map((d, i) => ({
        label: valueLabel(d.value),
        count: d.count,
        tone: DISTRIBUTION_TONES[i % DISTRIBUTION_TONES.length],
      }));
}

const legendOf = (stat: ColumnStat) =>
  partsOf(stat)
    .filter((p) => p.count > 0)
    .map((p) => `${p.label} ${p.count}명`)
    .join(', ');

/**
 * 막대 그림만. 점수 문항은 매우 긍정·긍정·보통 이하 누적 막대, 나머지는 값별 분포 막대다.
 * 표 칸처럼 좁은 곳에는 `compact`(낮은 막대)로 쓴다. 막대 폭은 값이라 `style`로 준다.
 */
export function StatBarGraphic({ stat, compact }: { stat: ColumnStat; compact?: boolean }) {
  const shown = partsOf(stat).filter((p) => p.count > 0);
  const total = shown.reduce((s, p) => s + p.count, 0);
  return (
    <div
      role="img"
      aria-label={legendOf(stat) || '응답 없음'}
      className={`flex w-full overflow-hidden border border-line ${compact ? 'h-2' : 'h-4'}`}
    >
      {shown.map((p) => (
        <span
          key={p.label}
          className={`${p.tone} border-r border-paper last:border-r-0`}
          style={{ width: `${(p.count / total) * 100}%` }}
        />
      ))}
    </div>
  );
}

/** 문항 하나의 목록 행: 이름, 막대, 보이는 숫자 풀이, 긍정률. */
export function StatBar({ stat }: { stat: ColumnStat }) {
  return (
    <li className="grid gap-1.5 border-t border-line py-3 sm:grid-cols-[10rem_minmax(0,1fr)_5rem] sm:items-center sm:gap-4">
      <span className="text-sm font-semibold">{stat.opsLabel ?? stat.header}</span>
      <div className="grid gap-1">
        <StatBarGraphic stat={stat} />
        <p className="text-[13px] text-muted">{legendOf(stat)}</p>
      </div>
      <span className="font-mono text-sm sm:text-right">
        <span className="sr-only">긍정률 </span>
        {percent(stat.positiveRate)}
      </span>
    </li>
  );
}
