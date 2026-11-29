import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  classifySurvey: vi.fn(),
  saveSurvey: vi.fn(),
  buildThemes: vi.fn(),
}));
vi.mock('@/features/auth/api/verify-operator.server', async () => {
  class OperatorError extends Error {
    constructor(
      readonly status: 401 | 403,
      message: string,
    ) {
      super(message);
    }
  }
  return { OperatorError, verifyOperator: mocks.verifyOperator };
});
vi.mock('@/shared/lib/claude/usage-repo.server', () => ({ defaultClaudeCaller: () => ({}) }));
vi.mock('@/shared/lib/firebase/admin.server', () => ({ adminDb: () => ({}) }));
vi.mock('@/shared/config/env.server', () => ({ googleOAuthClient: () => null }));
vi.mock('@/features/import-survey/api/classify.server', async (orig) => ({
  ...(await orig<object>()),
  classifySurvey: mocks.classifySurvey,
}));
vi.mock('@/features/import-survey/api/save-survey.server', async (orig) => ({
  ...(await orig<object>()),
  saveSurvey: mocks.saveSurvey,
}));
vi.mock('@/features/import-survey/api/themes.server', async (orig) => ({
  ...(await orig<object>()),
  buildThemes: mocks.buildThemes,
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import {
  SheetsUnavailableError,
  SheetUrlError,
} from '@/features/import-survey/api/classify.server';
import { SurveyHeaderMismatchError } from '@/features/import-survey/api/save-survey.server';
import { BudgetExceededError } from '@/shared/lib/claude/client.server';
import { SheetAccessError, SheetFormatError } from '@/shared/lib/google/sheets.server';
import { POST as classify } from './classify/route';
import { POST as save } from './route';
import { POST as themes } from './themes/route';

const p = { params: Promise.resolve({ id: 'e1' }) };
const req = (body?: unknown) =>
  new Request('http://x.test', {
    method: 'POST',
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const col = { header: 'h', kind: 'text', category: 'good' };

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
});

test('운영진이 아니면 403이고 아무것도 부르지 않는다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  for (const res of [
    await classify(req({ sheetUrl: 'u' }), p),
    await save(req({ sheetUrl: 'u', columns: [col] }), p),
    await themes(req(), p),
  ])
    expect(res.status).toBe(403);
  expect(mocks.classifySurvey).not.toHaveBeenCalled();
  expect(mocks.saveSurvey).not.toHaveBeenCalled();
  expect(mocks.buildThemes).not.toHaveBeenCalled();
});

test('정상 응답', async () => {
  mocks.classifySurvey.mockResolvedValue({ sheetTitle: 't', columns: [] });
  expect(await (await classify(req({ sheetUrl: 'u' }), p)).json()).toEqual({
    sheetTitle: 't',
    columns: [],
  });
  mocks.saveSurvey.mockResolvedValue({ responseCount: 3 });
  const res = await save(req({ sheetUrl: 'u', columns: [col] }), p);
  expect(await res.json()).toEqual({ responseCount: 3 });
  expect(mocks.saveSurvey.mock.calls[0][2]).toMatchObject({ by: 'a@gdg.dev', sheetUrl: 'u' });
  mocks.buildThemes.mockResolvedValue({ good: [], improve: [], topics: [], insights: [] });
  expect(await (await themes(req(), p)).json()).toEqual({
    themes: { good: [], improve: [], topics: [], insights: [] },
  });
});

test('오류 상태와 문구', async () => {
  const cases: [Error, number, string][] = [
    [new SheetUrlError(), 400, 'Google 시트 주소가 아닙니다.'],
    [
      new SheetsUnavailableError(),
      409,
      'Google 시트를 읽을 수 없습니다. 개발 담당에게 Google 연결을 요청해 주세요.',
    ],
    [
      new SheetAccessError(),
      409,
      '시트를 열 수 없습니다. contact.gdgbusan@gmail.com에 보기 권한이 있는지 확인해 주세요.',
    ],
    [new SheetFormatError(), 409, '설문 응답 탭(첫 칸이 「타임스탬프」)을 찾지 못했습니다.'],
    [new BudgetExceededError('rt-secret'), 429, '이번 달 Claude 사용 한도에 도달했습니다'],
  ];
  for (const [err, status, msg] of cases) {
    mocks.classifySurvey.mockRejectedValueOnce(err);
    const res = await classify(req({ sheetUrl: 'u' }), p);
    expect(res.status).toBe(status);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: msg });
    expect(text).not.toContain('rt-secret');
  }
  mocks.saveSurvey.mockRejectedValueOnce(new SurveyHeaderMismatchError());
  const res = await save(req({ sheetUrl: 'u', columns: [col] }), p);
  expect(res.status).toBe(409);
  expect(await res.json()).toEqual({ error: '시트의 문항이 바뀌었습니다. 다시 가져와 주세요.' });
});

test.each([0, 6, 2.5])(
  '점수 대응이 1~5 정수가 아니면(%s) 400이고 저장하지 않는다',
  async (score) => {
    const scaleCol = { header: 'h', kind: 'scale', category: 'overall', scale: { 보통: score } };
    const res = await save(req({ sheetUrl: 'u', columns: [scaleCol] }), p);
    expect(res.status).toBe(400);
    expect(mocks.saveSurvey).not.toHaveBeenCalled();
  },
);
