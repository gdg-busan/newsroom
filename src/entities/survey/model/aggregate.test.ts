import { expect, test } from 'vitest';
import { columnStats, eventDashboard, overviewRows } from './aggregate';
import { makeSurvey } from './factories';

const scaleSurvey = (category: 'overall' | 'difficulty' = 'overall') =>
  makeSurvey({
    columns: [{ header: '점수', kind: 'scale', category }],
    responses: [5, 5, 4, 3, 1].map((v) => ({ '0': v })),
    responseCount: 5,
  });

test('점수 문항의 평균·긍정률·막대 구간', () => {
  const [s] = columnStats(scaleSurvey());
  expect(s.mean).toBe(3.6);
  expect(s.positiveRate).toBe(0.6);
  expect(s.buckets).toEqual({ top: 2, positive: 1, rest: 2 });
});

test('선택 문항의 긍정률', () => {
  const survey = makeSurvey({
    columns: [{ header: '재참여', kind: 'choice', category: 'revisit', positiveValues: ['예'] }],
    responses: [{ '0': '예' }, { '0': '예' }, { '0': '아니오' }],
  });
  const [s] = columnStats(survey);
  expect(s.positiveRate).toBeCloseTo(2 / 3);
  expect(s.mean).toBeNull();
});

test('difficulty는 분포만 있다', () => {
  const [s] = columnStats(scaleSurvey('difficulty'));
  expect(s.mean).toBeNull();
  expect(s.positiveRate).toBeNull();
  expect(s.distribution).toHaveLength(4);
});

test('eventDashboard 핵심 숫자와 항목 묶음', () => {
  const d = eventDashboard(makeSurvey());
  expect(d.kpis.overall).toBeCloseTo(4.25);
  expect(d.kpis.revisit).toBeCloseTo(0.75);
  expect(d.kpis.usefulness).toBeNull();
  expect(d.ops.map((o) => o.opsLabel)).toEqual(['다과']);
  const noRevisit = eventDashboard(scaleSurvey());
  expect(noRevisit.kpis.revisit).toBeNull();
});

test('overviewRows는 날짜순이고 없는 항목은 키가 없다', () => {
  const rows = overviewRows([
    { eventId: 'b', title: 'B', date: '2026-02-01', survey: makeSurvey() },
    { eventId: 'a', title: 'A', date: '2026-01-01', survey: scaleSurvey() },
  ]);
  expect(rows.map((r) => r.eventId)).toEqual(['a', 'b']);
  expect(rows[0].values.overall?.mean).toBe(3.6);
  expect('revisit' in rows[0].values).toBe(false);
  expect(rows[1].values.revisit?.positiveRate).toBeCloseTo(0.75);
});
