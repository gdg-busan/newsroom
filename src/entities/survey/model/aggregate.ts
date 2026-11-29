import type { Survey, SurveyCategory, SurveyColumn } from './schema';

export type ColumnStat = {
  header: string;
  category: SurveyCategory;
  opsLabel?: string;
  n: number;
  mean: number | null;
  positiveRate: number | null;
  buckets: { top: number; positive: number; rest: number } | null;
  distribution: { value: string; count: number }[];
};

type Tally = { n: number; sum: number; pos: number; scored: number };

function valuesOf(survey: Survey, index: number) {
  return survey.responses.flatMap((r) => {
    const v = r[String(index)];
    return v === undefined ? [] : [v];
  });
}

function tally(survey: Survey, col: SurveyColumn, index: number): Tally {
  const vals = valuesOf(survey, index);
  if (col.kind === 'scale') {
    const nums = vals.filter((v): v is number => typeof v === 'number');
    return {
      n: nums.length,
      sum: nums.reduce((s, v) => s + v, 0),
      pos: nums.filter((v) => v >= 4).length,
      scored: nums.length,
    };
  }
  const positive = new Set(col.positiveValues ?? []);
  return {
    n: vals.length,
    sum: 0,
    pos: vals.filter((v) => positive.has(String(v))).length,
    scored: 0,
  };
}

const rate = (num: number, den: number) => (den ? num / den : null);

function statOf(survey: Survey, col: SurveyColumn, index: number): ColumnStat {
  const t = tally(survey, col, index);
  const vals = valuesOf(survey, index);
  const counts = new Map<string, number>();
  for (const v of vals) counts.set(String(v), (counts.get(String(v)) ?? 0) + 1);
  const flat = col.category === 'difficulty'; // 좋고 나쁨이 아니라 분포로만 본다.
  const scale = col.kind === 'scale';
  const nums = vals.filter((v): v is number => typeof v === 'number');
  return {
    header: col.header,
    category: col.category,
    ...(col.opsLabel ? { opsLabel: col.opsLabel } : {}),
    n: t.n,
    mean: scale && !flat ? rate(t.sum, t.n) : null,
    positiveRate: flat ? null : rate(t.pos, t.n),
    buckets:
      scale && !flat && t.n
        ? {
            top: nums.filter((v) => v === 5).length,
            positive: nums.filter((v) => v === 4).length,
            rest: nums.filter((v) => v < 4).length,
          }
        : null,
    distribution: [...counts]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => (scale ? Number(a.value) - Number(b.value) : b.count - a.count)),
  };
}

/** 점수·선택 열마다 통계를 만든다. 주관식·제외 열은 건너뛴다. */
export function columnStats(survey: Survey): ColumnStat[] {
  return survey.columns.flatMap((col, i) =>
    col.kind === 'scale' || col.kind === 'choice' ? [statOf(survey, col, i)] : [],
  );
}

export function eventDashboard(survey: Survey) {
  const stats = columnStats(survey);
  const of = (c: SurveyCategory) => stats.filter((s) => s.category === c);
  return {
    responseCount: survey.responseCount,
    kpis: {
      overall: of('overall')[0]?.mean ?? null,
      usefulness: of('usefulness')[0]?.positiveRate ?? null,
      revisit: of('revisit')[0]?.positiveRate ?? null,
    },
    session: [...of('content'), ...of('relevance'), ...of('usefulness')],
    ops: of('ops'),
    difficulty: of('difficulty'),
  };
}

const OVERVIEW_KEYS = [
  'overall',
  'content',
  'relevance',
  'usefulness',
  'ops',
  'networking',
  'revisit',
] as const;
type OverviewKey = (typeof OVERVIEW_KEYS)[number];

/** 행사별 비교표 행(날짜순). 같은 항목의 열이 여럿이면 응답을 합쳐 계산한다. */
export function overviewRows(
  entries: { eventId: string; title: string; date: string; survey: Survey }[],
) {
  return [...entries]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(({ eventId, title, date, survey }) => {
      const values: Partial<
        Record<OverviewKey, { mean: number | null; positiveRate: number | null }>
      > = {};
      for (const key of OVERVIEW_KEYS) {
        const cols = survey.columns.flatMap((c, i) =>
          c.category === key && (c.kind === 'scale' || c.kind === 'choice') ? [{ c, i }] : [],
        );
        if (!cols.length) continue;
        const sum: Tally = { n: 0, sum: 0, pos: 0, scored: 0 };
        for (const { c, i } of cols) {
          const t = tally(survey, c, i);
          sum.n += t.n;
          sum.sum += t.sum;
          sum.pos += t.pos;
          sum.scored += t.scored;
        }
        values[key] = { mean: rate(sum.sum, sum.scored), positiveRate: rate(sum.pos, sum.n) };
      }
      return { eventId, title, date, values };
    });
}
