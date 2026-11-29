// 이 슬라이스의 서버 테스트 전용 도우미. 가짜 시트·가짜 Claude만 만든다.
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { fakeGoogleFetch } from '@/shared/lib/google/fake-google.server';
import { SHEETS_SCOPE } from '@/shared/lib/google/tokens.server';

export const BASE = 'https://sheets.googleapis.com/v4/spreadsheets/sid';
export const SHEET_URL = 'https://docs.google.com/spreadsheets/d/sid/edit';
export const HEADER = ['타임스탬프', '이메일 주소', '전반 만족도', '좋았던 점'];
export const ROWS = [
  HEADER,
  ['t1', 'p1@example.test', '5', '발표가 좋았습니다'],
  ['t2', 'p2@example.test', '4', '간식이 맛있었습니다'],
];
export const CONN = {
  refreshToken: 'rt-fake',
  accountEmail: 'contact@example.test',
  connectedAt: '2026-11-29T00:00:00.000Z',
  status: 'ok',
  scopes: `${SHEETS_SCOPE} openid`,
};

export function fakeSheetFetch(rows: string[][] = ROWS) {
  return fakeGoogleFetch({
    'POST https://oauth2.googleapis.com/token': () => Response.json({ access_token: 'at-fake' }),
    [`GET ${BASE}`]: () =>
      Response.json({
        properties: { title: '가짜 설문' },
        sheets: [{ properties: { title: '응답' } }],
      }),
    [`GET ${BASE}/values:batchGet`]: () =>
      Response.json({ valueRanges: [{ values: [['타임스탬프']] }] }),
    [`GET ${BASE}/values/${encodeURIComponent("'응답'")}!A:ZZ`]: () =>
      Response.json({ values: rows }),
  });
}

/** 요청 문자열을 기록하고 `answer`를 돌려주는 가짜 Claude. */
export function fakeCaller(answer: (prompt: string) => unknown = () => ({})) {
  const prompts: string[] = [];
  const caller: ClaudeCaller = {
    // biome-ignore lint/suspicious/noExplicitAny: 테스트용 가짜
    structured: async (opts: any) => {
      prompts.push(opts.prompt);
      return opts.schema.parse(answer(opts.prompt));
    },
  };
  return { caller, prompts };
}

export function setup(
  opts: {
    docs?: Record<string, Record<string, unknown>>;
    rows?: string[][];
    answer?: (p: string) => unknown;
    conn?: Record<string, unknown> | null;
  } = {},
) {
  const docs = {
    ...(opts.conn === null ? {} : { 'system/google': opts.conn ?? CONN }),
    ...opts.docs,
  };
  const fs = fakeFirestore(docs);
  const fetch = fakeSheetFetch(opts.rows);
  const claude = fakeCaller(opts.answer);
  const deps = {
    db: fs.db as never,
    google: { fetch, clientId: 'cid-fake', clientSecret: 'cs-fake' },
    caller: claude.caller,
  };
  return { ...fs, fetch, ...claude, deps };
}
