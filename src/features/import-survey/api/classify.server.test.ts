import { expect, test } from 'vitest';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';
import { SheetFormatError } from '@/shared/lib/google/sheets.server';
import { classifySurvey, SheetsUnavailableError, SheetUrlError } from './classify.server';
import { BASE, CONN, SHEET_URL, setup } from './test-helpers.server';

const answer = () => ({
  columns: [
    {
      index: 2,
      kind: 'scale',
      category: 'overall',
      scaleMap: [
        { value: '5', score: 5 },
        { value: '4', score: 4 },
      ],
      positiveValues: null,
    },
  ],
});
const names = ['타임스탬프', '이메일 주소'];

test('이메일 값과 제외 열은 Claude에 가지 않고 제외로 채운다', async () => {
  const s = setup({
    answer: () => ({
      columns: [
        {
          index: 2,
          kind: 'scale',
          category: 'overall',
          scaleMap: [{ value: '5', score: 5 }],
          positiveValues: null,
        },
        { index: 3, kind: 'text', category: 'good', scaleMap: null, positiveValues: null },
      ],
    }),
  });
  const out = await classifySurvey(s.deps, 'e1', SHEET_URL);
  expect(s.prompts).toHaveLength(1);
  expect(s.prompts[0]).not.toContain('p1@example.test');
  for (const n of names) expect(s.prompts[0]).not.toContain(n);
  expect(out.sheetTitle).toBe('가짜 설문');
  expect(out.columns.map((c) => c.kind)).toEqual(['exclude', 'exclude', 'scale', 'text']);
  expect(out.columns[2].scale).toEqual({ '5': 5 });
});

test('기존 문서에 같은 머리글이 있으면 그 분류를 쓰고 새 열만 Claude에 보낸다', async () => {
  const prev = { header: '전반 만족도', kind: 'scale', category: 'overall', scale: { '5': 5 } };
  const s = setup({
    docs: { 'surveys/e1': { columns: [prev] } },
    answer: () => ({
      columns: [{ index: 3, kind: 'text', category: 'good', scaleMap: null, positiveValues: null }],
    }),
  });
  const out = await classifySurvey(s.deps, 'e1', SHEET_URL);
  expect(out.columns[2]).toEqual(prev);
  expect(s.prompts[0]).toContain('좋았던 점');
  expect(s.prompts[0]).not.toContain('전반 만족도');
});

test('새 열이 없으면 Claude를 부르지 않는다', async () => {
  const s = setup({
    docs: {
      'surveys/e1': {
        columns: [
          { header: '전반 만족도', kind: 'scale', category: 'overall' },
          { header: '좋았던 점', kind: 'text', category: 'good' },
        ],
      },
    },
  });
  await classifySurvey(s.deps, 'e1', SHEET_URL);
  expect(s.prompts).toHaveLength(0);
});

test('시트 권한이 없으면 Sheets를 부르지 않는다', async () => {
  for (const conn of [null, { ...CONN, scopes: 'openid' }, { ...CONN, status: 'reauth' }]) {
    const s = setup({ conn, answer });
    await expect(classifySurvey(s.deps, 'e1', SHEET_URL)).rejects.toBeInstanceOf(
      SheetsUnavailableError,
    );
    expect(s.fetch.calls).toHaveLength(0);
  }
});

test('주소 형식 오류와 응답 탭 없음은 각 오류로 던진다', async () => {
  const s = setup({ answer });
  await expect(classifySurvey(s.deps, 'e1', 'https://x.test')).rejects.toBeInstanceOf(
    SheetUrlError,
  );
  const t = setup({ answer });
  t.deps.google.fetch = fakeGoogleFetch({
    'POST https://oauth2.googleapis.com/token': () => Response.json({ access_token: 'a' }),
    [`GET ${BASE}`]: () => Response.json({ sheets: [{ properties: { title: '메모' } }] }),
    [`GET ${BASE}/values:batchGet`]: () => Response.json({ valueRanges: [{ values: [['메모']] }] }),
  });
  await expect(classifySurvey(t.deps, 'e1', SHEET_URL)).rejects.toBeInstanceOf(SheetFormatError);
});

test('토큰이 철회되면 reauth로 표시하고 연결 오류로 던진다', async () => {
  const s = setup({ answer });
  s.deps.google.fetch = fakeGoogleFetch({
    'POST https://oauth2.googleapis.com/token': () =>
      Response.json({ error: 'invalid_grant' }, { status: 400 }),
  });
  await expect(classifySurvey(s.deps, 'e1', SHEET_URL)).rejects.toBeInstanceOf(
    SheetsUnavailableError,
  );
  expect(s.store.get('system/google')?.status).toBe('reauth');
});

test('Sheets API가 꺼져 있으면 연결 오류로 던지고 다시 연결로 표시하지 않는다', async () => {
  const s = setup({ answer });
  s.deps.google.fetch = fakeGoogleFetch({
    'POST https://oauth2.googleapis.com/token': () => Response.json({ access_token: 'a' }),
    [`GET ${BASE}`]: () =>
      Response.json(
        { error: { code: 403, errors: [{ reason: 'accessNotConfigured' }] } },
        { status: 403 },
      ),
  });
  await expect(classifySurvey(s.deps, 'e1', SHEET_URL)).rejects.toBeInstanceOf(
    SheetsUnavailableError,
  );
  expect(s.store.get('system/google')?.status).not.toBe('reauth');
});

test('닉네임·값이 모두 다른 열의 값은 Claude 요청에 없다', async () => {
  const rows = [
    ['타임스탬프', '닉네임', '발표자 이름은?', '전반 만족도', '참가 경로'],
    ['t1', 'dokkaebi', 'kim-fake', '5', '지인'],
    ['t2', 'nuri', 'lee-fake', '4', '지인'],
    ['t3', 'bada', 'park-fake', '5', '검색'],
  ];
  const s = setup({
    rows,
    answer: () => ({
      columns: [
        {
          index: 3,
          kind: 'scale',
          category: 'overall',
          scaleMap: [
            { value: '5', score: 9 },
            { value: '4', score: 4 },
          ],
          positiveValues: null,
        },
        { index: 4, kind: 'choice', category: 'other', scaleMap: null, positiveValues: null },
      ],
    }),
  });
  const out = await classifySurvey(s.deps, 'e1', SHEET_URL);
  for (const v of ['dokkaebi', 'nuri', 'bada', 'kim-fake', 'lee-fake', 'park-fake'])
    expect(s.prompts[0]).not.toContain(v);
  expect(out.columns[3].scale).toEqual({ '4': 4 }); // 범위 밖 점수는 버린다
});

test('유효한 점수가 하나도 없으면 빈 scale로 둔다', async () => {
  const s = setup({
    answer: () => ({
      columns: [
        {
          index: 2,
          kind: 'scale',
          category: 'overall',
          scaleMap: [
            { value: '5', score: 0 },
            { value: '4', score: 2.5 },
          ],
          positiveValues: null,
        },
        { index: 3, kind: 'text', category: 'good', scaleMap: null, positiveValues: null },
      ],
    }),
  });
  const out = await classifySurvey(s.deps, 'e1', SHEET_URL);
  expect(out.columns[2]).toMatchObject({ kind: 'scale', scale: {} });
});
