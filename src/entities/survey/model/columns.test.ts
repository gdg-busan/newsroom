import { expect, test } from 'vitest';
import {
  columnDigest,
  fitToDocLimit,
  forcedExclude,
  normalizeResponses,
  opsLabelOf,
  stripContacts,
  themesToSummaryText,
} from './columns';
import { makeSurvey } from './factories';
import type { SurveyColumn } from './schema';

test('타임스탬프와 개인정보 제목 열은 강제로 제외한다', () => {
  for (const h of [
    '타임스탬프',
    '이메일 주소',
    '경품 당첨자 확인을 위한 성함을 입력해 주세요.',
    '연락처를 남겨주세요!',
  ])
    expect(forcedExclude(h, [])).toBe(true);
  expect(forcedExclude('오늘 행사에 전반적으로 얼마나 만족하셨나요?', ['매우 좋았다'])).toBe(false);
});

test('제목이 무해해도 값의 절반 이상이 이메일·전화 형식이면 제외한다', () => {
  expect(forcedExclude('추첨용', ['a@b.dev', '010-0000-0000', '없음'])).toBe(true);
  expect(forcedExclude('추첨용', ['a@b.dev', '없음', '없음'])).toBe(false);
});

test('columnDigest는 값 종류가 11개면 distinct를 뺀다', () => {
  const many = Array.from({ length: 11 }, (_, i) => `v${i}`);
  expect(columnDigest('h', many).distinct).toBeUndefined();
  const repeated = [...many.slice(0, 5), ...many.slice(0, 5)];
  expect(columnDigest('h', repeated).distinct).toHaveLength(5);
  expect(columnDigest('h', ['가나', '', '가나다'])).toMatchObject({ count: 2, avgLength: 3 });
});

test('columnDigest는 값이 모두 다르면 distinct를 뺀다', () => {
  expect(columnDigest('h', ['가', '나', '다']).distinct).toBeUndefined();
  expect(columnDigest('h', ['가']).distinct).toEqual(['가']);
});

test('닉네임·소속·SNS 제목 열도 강제로 제외한다', () => {
  for (const h of ['닉네임', '소속', 'GitHub 아이디', '카카오톡 ID', 'Instagram', '인스타', 'Name'])
    expect(forcedExclude(h, [])).toBe(true);
});

test('normalizeResponses는 답변 속 연락처를 지운다', () => {
  const cols: SurveyColumn[] = [{ header: '의견', kind: 'text', category: 'good' }];
  const out = normalizeResponses(
    [['자료는 p9@example.test 와 010-1234-5678 로'], ['010-1234-5678']],
    cols,
  );
  expect(JSON.stringify(out)).not.toMatch(/p9@|010-1234/);
  expect(out[1]).toEqual({});
});

test('opsLabelOf는 대괄호 안을 돌려준다', () => {
  expect(opsLabelOf('행사 운영에 얼마나 만족하셨나요? [다과]')).toBe('다과');
  expect(opsLabelOf('전반 만족도')).toBeUndefined();
});

test('normalizeResponses는 두 방향의 척도를 모두 5=좋음으로 바꾼다', () => {
  const cols: SurveyColumn[] = [
    { header: '이름', kind: 'exclude', category: 'other' },
    {
      header: '운영',
      kind: 'scale',
      category: 'ops',
      scale: { '1 매우 만족': 5, '5 매우 불만족': 1 },
    },
    {
      header: 'I/O',
      kind: 'scale',
      category: 'ops',
      scale: { '5 (매우 만족)': 5, '1 (매우 불만)': 1, '4': 4 },
    },
    { header: '의견', kind: 'text', category: 'good' },
  ];
  const out = normalizeResponses(
    [
      ['가짜', '1 매우 만족', '5 (매우 만족)', '  좋아요  '],
      ['가짜', '5 매우 불만족', '4', '   '],
      ['가짜', '모름', '', ''],
    ],
    cols,
  );
  expect(out[0]).toEqual({ '1': 5, '2': 5, '3': '좋아요' });
  expect(out[1]).toEqual({ '1': 1, '2': 4 });
  expect(out[2]).toEqual({});
});

test('fitToDocLimit는 한도를 넘으면 주관식을 300자로 자른다', () => {
  const s = makeSurvey({ responses: [{ '3': 'ㄱ'.repeat(1000), '0': 5 }] });
  expect(fitToDocLimit(s)).toBe(s);
  const cut = fitToDocLimit(s, 500);
  expect(cut.truncated).toBe(true);
  expect(String(cut.responses[0]['3'])).toHaveLength(300);
  expect(cut.responses[0]['0']).toBe(5);
});

test('stripContacts는 이메일과 전화번호를 지운다', () => {
  const out = stripContacts('연락은 a@b.dev 또는 010-1234-5678');
  expect(out).not.toContain('a@b.dev');
  expect(out).not.toContain('010-1234-5678');
});

test('themesToSummaryText는 네 제목 줄을 가진다', () => {
  const text = themesToSummaryText({
    good: [{ keyword: '발표', summary: '내용이 좋음', count: 3 }],
    improve: [],
    topics: [],
    insights: ['간식을 늘린다'],
  });
  for (const t of ['우수 평가', '개선 요청', '희망 주제', '운영 시사점'])
    expect(text.split('\n')).toContain(t);
  expect(text).toContain('발표: 내용이 좋음 (3명)');
});
