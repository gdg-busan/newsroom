import { expect, test } from 'vitest';
import type { SurveyColumn } from '@/entities/survey';
import { SurveyHeaderMismatchError, saveSurvey } from './save-survey.server';
import { HEADER, SHEET_URL, setup } from './test-helpers.server';

const columns = (over: Partial<SurveyColumn>[] = []): SurveyColumn[] =>
  [
    { header: HEADER[0], kind: 'exclude', category: 'other' },
    { header: HEADER[1], kind: 'text', category: 'other' }, // 클라이언트가 풀어 보낸 이메일 열
    { header: HEADER[2], kind: 'scale', category: 'overall', scale: { '5': 5, '4': 4 } },
    { header: HEADER[3], kind: 'text', category: 'good' },
  ].map((c, i) => ({ ...(c as SurveyColumn), ...over[i] }));
const themes = {
  good: [{ keyword: '발표', summary: '발표가 좋았다', count: 1 }],
  improve: [],
  topics: [],
  insights: [],
};
const input = (c = columns()) => ({ sheetUrl: SHEET_URL, columns: c, by: 'a@gdg.dev' });
const base = { 'events/e1': { title: 't', review: { albumUrl: 'x', sheetUrl: '' } } };

test('머리글이 하나 다르면 SurveyHeaderMismatchError이고 쓰지 않는다', async () => {
  const s = setup({ docs: base });
  const bad = columns([{}, {}, { header: '바뀐 문항' }]);
  await expect(saveSurvey(s.deps, 'e1', input(bad))).rejects.toBeInstanceOf(
    SurveyHeaderMismatchError,
  );
  expect(s.store.has('surveys/e1')).toBe(false);
  expect(s.store.get('events/e1')?.review).toEqual({ albumUrl: 'x', sheetUrl: '' });
});

test('이메일 열을 text로 보내도 저장 문서에 이메일 값이 없다', async () => {
  const s = setup({ docs: base, answer: () => themes });
  const out = await saveSurvey(s.deps, 'e1', input());
  expect(out.responseCount).toBe(2);
  const doc = JSON.stringify(s.store.get('surveys/e1'));
  expect(doc).not.toContain('p1@example.test');
  expect(doc).not.toContain('p2@example.test');
  expect(s.store.get('surveys/e1')?.responses).toEqual([
    { '2': 5, '3': '발표가 좋았습니다' },
    { '2': 4, '3': '간식이 맛있었습니다' },
  ]);
  expect(s.store.get('surveys/e1')?.themes).toEqual(themes);
});

test('저장 후 review.sheetUrl을 갱신하고 albumUrl은 남긴다', async () => {
  const s = setup({ docs: base, answer: () => themes });
  await saveSurvey(s.deps, 'e1', input());
  expect(s.store.get('events/e1')?.review).toEqual({ albumUrl: 'x', sheetUrl: SHEET_URL });
});

test('review가 없던 행사에 저장해도 albumUrl을 빈 값으로 함께 쓴다', async () => {
  const s = setup({ docs: { 'events/e1': { title: 't' } }, answer: () => themes });
  await saveSurvey(s.deps, 'e1', input());
  expect(s.store.get('events/e1')?.review).toEqual({ albumUrl: '', sheetUrl: SHEET_URL });
});

test('Claude 요약이 실패해도 저장은 성공하고 themes는 null', async () => {
  const s = setup({
    docs: base,
    answer: () => {
      throw new Error('boom');
    },
  });
  const out = await saveSurvey(s.deps, 'e1', input());
  expect(out).toEqual({ responseCount: 2 });
  expect(s.store.get('surveys/e1')?.themes).toBeNull();
});

test('주관식 답변 속 연락처는 저장하지 않고 요약 요청에도 없다', async () => {
  const rows = [
    HEADER,
    ['t1', 'p1@example.test', '5', '자료는 p9@example.test 와 010-1234-5678 로 주세요'],
    ['t2', 'p2@example.test', '4', '발표가 좋았습니다'],
    ['t3', 'p3@example.test', '5', '간식이 맛있었습니다'],
  ];
  const s = setup({ docs: base, rows, answer: () => themes });
  await saveSurvey(s.deps, 'e1', input());
  const doc = JSON.stringify(s.store.get('surveys/e1'));
  expect(doc).not.toMatch(/p9@example|010-1234/);
  expect(s.prompts).toHaveLength(1);
  expect(s.prompts[0]).not.toMatch(/p9@example|010-1234/);
  expect(s.prompts[0]).toContain('발표가 좋았습니다');
});
