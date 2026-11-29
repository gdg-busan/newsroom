import type { ColumnStat } from '@/entities/survey';

const DISTRIBUTION_TONES = ['bg-ink', 'bg-muted', 'bg-border', 'bg-line'];

export const percent = (rate: number | null) =>
  rate === null ? '—' : `${(rate * 100).toFixed(1)}%`;

/**
 * 문항 하나의 막대 행. 점수 문항은 매우 긍정·긍정·보통 이하 누적 막대, 나머지는 값별 분포 막대다.
 * 막대는 그림이라 `role="img"` 이름과 보이는 숫자 글자를 함께 둔다. 막대 폭은 값이라 `style`로 준다.
 */
export function StatBar({ stat }: { stat: ColumnStat }) {
  const parts = stat.buckets
    ? [
        { label: '매우 긍정', count: stat.buckets.top, tone: 'bg-ink' },
        { label: '긍정', count: stat.buckets.positive, tone: 'bg-muted' },
        { label: '보통 이하', count: stat.buckets.rest, tone: 'bg-line' },
      ]
    : stat.distribution.map((d, i) => ({
        label: d.value,
        count: d.count,
        tone: DISTRIBUTION_TONES[i % DISTRIBUTION_TONES.length],
      }));
  const total = parts.reduce((s, p) => s + p.count, 0);
  const shown = parts.filter((p) => p.count > 0);
  const legend = shown.map((p) => `${p.label} ${p.count}명`).join(', ');
  return (
    <li className="grid gap-1.5 border-t border-line py-3 sm:grid-cols-[10rem_minmax(0,1fr)_5rem] sm:items-center sm:gap-4">
      <span className="text-sm font-semibold">{stat.opsLabel ?? stat.header}</span>
      <div className="grid gap-1">
        <div
          role="img"
          aria-label={legend || '응답 없음'}
          className="flex h-4 w-full overflow-hidden border border-line"
        >
          {shown.map((p) => (
            <span
              key={p.label}
              className={`${p.tone} border-r border-paper last:border-r-0`}
              style={{ width: `${(p.count / total) * 100}%` }}
            />
          ))}
        </div>
        <p className="text-[13px] text-muted">{legend}</p>
      </div>
      <span className="font-mono text-sm sm:text-right">{percent(stat.positiveRate)}</span>
    </li>
  );
}
