import { expect, test } from 'vitest';
import { fakeGoogleFetch } from './fake-google.server';
import { GoogleApiError } from './oauth.server';
import {
  parseSpreadsheetId,
  readResponseSheet,
  SheetAccessError,
  SheetFormatError,
  SheetsApiDisabledError,
} from './sheets.server';

const BASE = 'https://sheets.googleapis.com/v4/spreadsheets/sid';

function setup(opts: { meta?: () => Response; batch?: () => Response; values?: () => Response }) {
  const fetch = fakeGoogleFetch({
    'POST https://oauth2.googleapis.com/token': () => Response.json({ access_token: 'at-fake' }),
    [`GET ${BASE}`]:
      opts.meta ??
      (() =>
        Response.json({
          properties: { title: '가짜 설문' },
          sheets: [{ properties: { title: '메모' } }, { properties: { title: "응답's" } }],
        })),
    [`GET ${BASE}/values:batchGet`]:
      opts.batch ??
      (() =>
        Response.json({
          valueRanges: [{ values: [['메모']] }, { values: [['타임스탬프']] }],
        })),
    [`GET ${BASE}/values/${encodeURIComponent("'응답''s'")}!A:ZZ`]:
      opts.values ??
      (() => Response.json({ values: [['타임스탬프', '만족도', '의견'], ['t1', '5'], ['t2']] })),
  });
  return { fetch, deps: { fetch, clientId: 'cid-fake', clientSecret: 'cs-fake' } };
}

test('parseSpreadsheetId는 주소에서 id를 꺼내고 아니면 null', () => {
  expect(
    parseSpreadsheetId('https://docs.google.com/spreadsheets/d/abc_DEF-1/edit?usp=sharing'),
  ).toBe('abc_DEF-1');
  expect(parseSpreadsheetId('https://example.com/forms/d/abc')).toBeNull();
});

test('A1이 타임스탬프인 탭을 고르고 짧은 행을 머리글 길이로 채운다', async () => {
  const { deps } = setup({});
  await expect(readResponseSheet(deps, 'rt-fake', 'sid')).resolves.toEqual({
    title: '가짜 설문',
    tab: "응답's",
    rows: [
      ['타임스탬프', '만족도', '의견'],
      ['t1', '5', ''],
      ['t2', '', ''],
    ],
  });
});

test('응답 탭이 없으면 SheetFormatError', async () => {
  const { deps } = setup({
    batch: () => Response.json({ valueRanges: [{ values: [['메모']] }, {}] }),
  });
  await expect(readResponseSheet(deps, 'rt-fake', 'sid')).rejects.toThrow(SheetFormatError);
});

test.each([403, 404])('%i이면 SheetAccessError', async (status) => {
  const { deps } = setup({ meta: () => Response.json({ error: 'x' }, { status }) });
  await expect(readResponseSheet(deps, 'rt-fake', 'sid')).rejects.toThrow(SheetAccessError);
});

test('그 밖의 실패는 GoogleApiError이고 메시지에 access token이 없다', async () => {
  const { deps } = setup({ meta: () => Response.json({ error: 'at-fake' }, { status: 500 }) });
  const err = await readResponseSheet(deps, 'rt-fake', 'sid').catch((e) => e);
  expect(err).toBeInstanceOf(GoogleApiError);
  expect(err.message).not.toContain('at-fake');
});

test.each([
  { errors: [{ reason: 'accessNotConfigured', message: 'body-secret' }] },
  {
    details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'SERVICE_DISABLED' }],
  },
])('Sheets API가 꺼진 403은 SheetsApiDisabledError이고 본문을 싣지 않는다', async (error) => {
  const { deps } = setup({
    meta: () =>
      Response.json({ error: { code: 403, message: 'body-secret', ...error } }, { status: 403 }),
  });
  const err = await readResponseSheet(deps, 'rt-fake', 'sid').catch((e) => e);
  expect(err).toBeInstanceOf(SheetsApiDisabledError);
  expect(err.message).not.toContain('body-secret');
});

test('영어 Forms 응답 탭(A1 Timestamp)도 응답 탭으로 고른다', async () => {
  const { deps } = setup({
    batch: () =>
      Response.json({ valueRanges: [{ values: [['메모']] }, { values: [['Timestamp']] }] }),
  });
  await expect(readResponseSheet(deps, 'rt-fake', 'sid')).resolves.toMatchObject({ tab: "응답's" });
});
