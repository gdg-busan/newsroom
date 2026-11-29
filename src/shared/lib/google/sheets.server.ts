import { GoogleApiError, type GoogleDeps, refreshAccessToken } from './oauth.server';

const SHEETS_URL = 'https://sheets.googleapis.com/v4/spreadsheets';

/** 시트를 읽을 수 없다(403·404). 공유하지 않았거나 주소가 틀렸다. */
export class SheetAccessError extends Error {
  constructor() {
    super('시트를 읽을 수 없습니다');
    this.name = 'SheetAccessError';
  }
}

/** 프로젝트에서 Sheets API를 켜지 않았다(403). 시트 공유가 아니라 Google 연결 쪽 문제다. */
export class SheetsApiDisabledError extends Error {
  constructor() {
    super('Sheets API를 쓸 수 없습니다');
    this.name = 'SheetsApiDisabledError';
  }
}

/**
 * 403 본문에서 이유(reason)만 읽어 API가 꺼졌는지 본다. 본문은 메시지·로그에 싣지 않는다.
 * 미확인: `errors[].reason` `accessNotConfigured`, `details[].reason` `SERVICE_DISABLED`는
 * Google API 오류 문서 기준이고 실제 응답으로는 확인하지 않았다.
 */
async function isApiDisabled(res: Response): Promise<boolean> {
  const body: {
    error?: { errors?: { reason?: unknown }[]; details?: { reason?: unknown }[] };
  } | null = await res.json().catch(() => null);
  const reasons = [...(body?.error?.errors ?? []), ...(body?.error?.details ?? [])].map(
    (e) => e?.reason,
  );
  return reasons.some((r) => r === 'accessNotConfigured' || r === 'SERVICE_DISABLED');
}

/** A1이 「타임스탬프」(영어 Forms는 `Timestamp`)인 응답 탭이 없다. */
export class SheetFormatError extends Error {
  constructor() {
    super('응답 탭을 찾지 못했습니다');
    this.name = 'SheetFormatError';
  }
}

const RESPONSE_A1 = new Set(['타임스탬프', 'Timestamp']);

export function parseSpreadsheetId(url: string): string | null {
  return /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/.exec(url)?.[1] ?? null;
}

// 작은따옴표를 두 번 써서 이스케이프한 뒤 주소에 넣는다.
const quoted = (tab: string) => encodeURIComponent(`'${tab.replaceAll("'", "''")}'`);

/**
 * Google Forms 응답 시트를 읽는다. A1이 「타임스탬프」(영어 Forms는 `Timestamp`)인 첫 탭을 응답 탭으로 보고 `rows[0]`을 머리글로 둔다.
 * 미확인: 응답 형식은 공식 문서로만 확인했고 실제 시트로는 확인하지 않았다.
 */
export async function readResponseSheet(
  deps: GoogleDeps,
  refreshToken: string,
  spreadsheetId: string,
): Promise<{ title: string; tab: string; rows: string[][] }> {
  const accessToken = await refreshAccessToken(deps, refreshToken);
  const get = async (url: string) => {
    const res = await deps.fetch(url, { headers: { authorization: `Bearer ${accessToken}` } });
    if (res.status === 403 && (await isApiDisabled(res))) throw new SheetsApiDisabledError();
    if (res.status === 403 || res.status === 404) throw new SheetAccessError();
    if (!res.ok) throw new GoogleApiError(res.status);
    return res.json();
  };
  const id = encodeURIComponent(spreadsheetId);

  const meta: {
    properties?: { title?: string };
    sheets?: { properties?: { title?: string } }[];
  } = await get(`${SHEETS_URL}/${id}?fields=properties.title,sheets.properties.title`);
  const tabs = (meta.sheets ?? []).flatMap((s) => s.properties?.title ?? []);

  const ranges = tabs.map((t) => `ranges=${quoted(t)}!A1`).join('&');
  const batch: { valueRanges?: { values?: string[][] }[] } = tabs.length
    ? await get(`${SHEETS_URL}/${id}/values:batchGet?${ranges}`)
    : {};
  const index = tabs.findIndex((_, i) =>
    RESPONSE_A1.has(batch.valueRanges?.[i]?.values?.[0]?.[0] ?? ''),
  );
  if (index < 0) throw new SheetFormatError();
  const tab = tabs[index];

  const data: { values?: string[][] } = await get(`${SHEETS_URL}/${id}/values/${quoted(tab)}!A:ZZ`);
  const rows = data.values ?? [];
  const width = rows[0]?.length ?? 0;
  return {
    title: meta.properties?.title ?? '',
    tab,
    rows: rows.map((r) => (r.length < width ? [...r, ...Array(width - r.length).fill('')] : r)),
  };
}
