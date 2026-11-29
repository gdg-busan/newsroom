import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import {
  COLUMN_KINDS,
  columnDigest,
  forcedExclude,
  opsLabelOf,
  SURVEY_CATEGORIES,
  type SurveyColumn,
  surveyColumnSchema,
} from '@/entities/survey';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import type { GoogleDeps } from '@/shared/lib/google/oauth.server';
import { GoogleReauthError } from '@/shared/lib/google/oauth.server';
import {
  parseSpreadsheetId,
  readResponseSheet,
  SheetsApiDisabledError,
} from '@/shared/lib/google/sheets.server';
import {
  markGoogleReauth,
  readGoogleConnection,
  toGoogleStatus,
} from '@/shared/lib/google/tokens.server';
import { CLASSIFY_SYSTEM } from '../model/prompts';

export class SheetUrlError extends Error {
  name = 'SheetUrlError';
}
/** Google 연결이 없거나 시트 읽기 권한이 없거나 다시 연결해야 한다. */
export class SheetsUnavailableError extends Error {
  name = 'SheetsUnavailableError';
}

export type SurveyDeps = { db: Firestore; google: GoogleDeps | null; caller: ClaudeCaller };

/** 연결을 확인하고 응답 시트를 읽는다. 연결·권한이 없으면 Sheets를 부르지 않는다. */
export async function loadSheet(
  { db, google }: Pick<SurveyDeps, 'db' | 'google'>,
  sheetUrl: string,
) {
  const id = parseSpreadsheetId(sheetUrl);
  if (!id) throw new SheetUrlError();
  const conn = await readGoogleConnection(db);
  if (!conn || !google || !toGoogleStatus(conn).canReadSheets) throw new SheetsUnavailableError();
  try {
    return await readResponseSheet(google, conn.refreshToken, id);
  } catch (e) {
    // API가 꺼진 것은 다시 연결로 풀리지 않으므로 표시만 연결 오류로 바꾼다.
    if (e instanceof SheetsApiDisabledError) throw new SheetsUnavailableError();
    if (!(e instanceof GoogleReauthError)) throw e;
    await markGoogleReauth(db, conn.refreshToken);
    throw new SheetsUnavailableError();
  }
}

const answerSchema = z.object({
  columns: z.array(
    z.object({
      index: z.number(),
      kind: z.enum(COLUMN_KINDS),
      category: z.enum(SURVEY_CATEGORIES),
      scaleMap: z.array(z.object({ value: z.string(), score: z.number() })).nullable(),
      positiveValues: z.array(z.string()).nullable(),
    }),
  ),
});

const EXCLUDED = (header: string): SurveyColumn => ({ header, kind: 'exclude', category: 'other' });

export async function classifySurvey(
  deps: SurveyDeps,
  eventId: string,
  sheetUrl: string,
): Promise<{ sheetTitle: string; columns: SurveyColumn[] }> {
  const sheet = await loadSheet(deps, sheetUrl);
  const [header = [], ...data] = sheet.rows;
  const prev = z
    .array(surveyColumnSchema)
    .safeParse((await deps.db.doc(`surveys/${eventId}`).get()).data()?.columns);
  const known = new Map((prev.success ? prev.data : []).map((c) => [c.header, c]));
  const valuesOf = (i: number) => data.map((r) => r[i] ?? '');

  const columns: (SurveyColumn | null)[] = header.map((h, i) => {
    if (forcedExclude(h, valuesOf(i))) return EXCLUDED(h);
    return known.get(h) ?? null;
  });
  const pending = columns.flatMap((c, i) => (c ? [] : [i]));
  if (pending.length) {
    const digests = pending.map((i) => ({ index: i, ...columnDigest(header[i], valuesOf(i)) }));
    const out = await deps.caller.structured({
      kind: 'survey',
      system: CLASSIFY_SYSTEM,
      prompt: `<columns>\n${JSON.stringify(digests)}\n</columns>`,
      schema: answerSchema,
      effort: 'medium',
    });
    const byIndex = new Map(out.columns.map((c) => [c.index, c]));
    for (const i of pending) {
      const a = byIndex.get(i);
      const h = header[i];
      // Claude가 빠뜨린 열은 저장하지 않는 쪽(제외)으로 둔다.
      if (!a) {
        columns[i] = EXCLUDED(h);
        continue;
      }
      const opsLabel = a.category === 'ops' ? opsLabelOf(h) : undefined;
      columns[i] = {
        header: h,
        kind: a.kind,
        category: a.category,
        ...(opsLabel ? { opsLabel } : {}),
        ...(a.kind === 'scale' && a.scaleMap
          ? {
              // 점수는 1~5 정수만 받는다. 모두 걸러지면 빈 scale로 두어 검토 표에서 고치게 한다.
              scale: Object.fromEntries(
                a.scaleMap
                  .filter((m) => Number.isInteger(m.score) && m.score >= 1 && m.score <= 5)
                  .map((m) => [m.value, m.score]),
              ),
            }
          : {}),
        ...(a.positiveValues ? { positiveValues: a.positiveValues } : {}),
      };
    }
  }
  return { sheetTitle: sheet.title, columns: columns as SurveyColumn[] };
}
