import {
  fitToDocLimit,
  forcedExclude,
  normalizeResponses,
  type Survey,
  type SurveyColumn,
} from '@/entities/survey';
import { loadSheet, type SurveyDeps } from './classify.server';
import { buildThemes } from './themes.server';

export class SurveyHeaderMismatchError extends Error {
  name = 'SurveyHeaderMismatchError';
}
export class SurveyTooLargeError extends Error {
  name = 'SurveyTooLargeError';
}
export class EventNotFoundError extends Error {
  name = 'EventNotFoundError';
}

const DOC_LIMIT = 1_000_000;

export async function saveSurvey(
  deps: SurveyDeps,
  eventId: string,
  input: { sheetUrl: string; columns: SurveyColumn[]; by: string },
): Promise<{ responseCount: number }> {
  const eventRef = deps.db.doc(`events/${eventId}`);
  const event = await eventRef.get();
  if (!event.exists) throw new EventNotFoundError();

  const sheet = await loadSheet(deps, input.sheetUrl);
  const [header = [], ...data] = sheet.rows;
  if (
    header.length !== input.columns.length ||
    header.some((h, i) => h !== input.columns[i].header)
  ) {
    throw new SurveyHeaderMismatchError();
  }
  // 클라이언트가 제외를 풀어도 개인정보 열은 다시 막는다.
  const columns = input.columns.map((c, i) =>
    forcedExclude(
      c.header,
      data.map((r) => r[i] ?? ''),
    )
      ? { ...c, kind: 'exclude' as const }
      : c,
  );
  const responses = normalizeResponses(data, columns);
  const survey = fitToDocLimit({
    eventId,
    sheetUrl: input.sheetUrl,
    sheetTitle: sheet.title,
    importedAt: new Date().toISOString(),
    importedBy: input.by,
    responseCount: responses.length,
    columns,
    responses,
    truncated: false,
    themes: null,
    themesAt: null,
  } satisfies Survey);
  // fitToDocLimit은 자른 뒤 크기를 다시 확인하지 않는다.
  if (new TextEncoder().encode(JSON.stringify(survey)).length > DOC_LIMIT)
    throw new SurveyTooLargeError();

  await deps.db.doc(`surveys/${eventId}`).set(survey);
  const review = (event.data()?.review ?? {}) as Record<string, unknown>;
  await eventRef.update({ review: { albumUrl: '', ...review, sheetUrl: input.sheetUrl } });

  try {
    await buildThemes(deps, eventId);
  } catch (e) {
    console.error('설문 요약 실패', eventId, e instanceof Error ? e.name : 'unknown');
  }
  return { responseCount: survey.responseCount };
}
