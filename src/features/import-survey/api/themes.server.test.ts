import { expect, test } from 'vitest';
import { makeSurvey } from '@/entities/survey';
import { setup } from './test-helpers.server';
import { buildOverview, buildThemes } from './themes.server';

test('결과의 연락처를 저장 전에 지운다', async () => {
  const s = setup({
    docs: { 'surveys/e1': makeSurvey() },
    answer: () => ({
      good: [{ keyword: '발표', summary: '문의 a@b.dev', count: 2 }],
      improve: [],
      topics: [],
      insights: ['010-1234-5678 로 연락'],
    }),
  });
  const out = await buildThemes(s.deps, 'e1');
  expect(JSON.stringify(out)).not.toContain('a@b.dev');
  expect(JSON.stringify(s.store.get('surveys/e1')?.themes)).not.toContain('010-1234');
  expect(s.store.get('surveys/e1')?.themesAt).toEqual(expect.any(String));
  expect(s.prompts[0]).toContain('발표가 좋았습니다');
  expect(s.prompts[0]).not.toContain('"4"'); // 점수·선택 열은 보내지 않는다
});

test('text 열이 없으면 Claude 없이 빈 묶음', async () => {
  const survey = makeSurvey({ columns: makeSurvey().columns.slice(0, 3) });
  const s = setup({ docs: { 'surveys/e1': survey } });
  const out = await buildThemes(s.deps, 'e1');
  expect(out).toEqual({ good: [], improve: [], topics: [], insights: [] });
  expect(s.prompts).toHaveLength(0);
});

test('종합은 모든 설문의 improve·topics를 행사 id와 함께 보내고 저장한다', async () => {
  const t = {
    good: [],
    improve: [{ keyword: '주차', summary: '주차 어려움', count: 3 }],
    topics: [],
    insights: [],
  };
  const s = setup({
    docs: {
      'surveys/e1': makeSurvey({ themes: t }),
      'surveys/e2': makeSurvey({ eventId: 'e2', themes: t }),
    },
    answer: () => ({
      items: [{ keyword: '주차', summary: '반복', eventIds: ['e1', 'e2', 'zz'] }],
      topics: [],
    }),
  });
  const out = await buildOverview({ db: s.deps.db, caller: s.caller });
  expect(s.prompts[0]).toContain('e1');
  expect(s.prompts[0]).toContain('e2');
  expect(out.items[0].eventIds).toEqual(['e1', 'e2']);
  expect(s.store.get('surveyOverview/latest')).toEqual(out);
});
