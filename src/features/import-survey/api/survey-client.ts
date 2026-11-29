'use client';

import type { SurveyColumn, SurveyOverview, SurveyThemes } from '@/entities/survey';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';

async function post<T>(url: string, body: unknown, fallback: string): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${await getIdTokenOrThrow()}`,
      'content-type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.error ?? fallback);
  return out;
}

export function classifySurveyRequest(eventId: string, sheetUrl: string) {
  return post<{ sheetTitle: string; columns: SurveyColumn[] }>(
    `/api/events/${eventId}/survey/classify`,
    { sheetUrl },
    '설문 열을 분류하지 못했습니다',
  );
}

export function saveSurveyRequest(
  eventId: string,
  body: { sheetUrl: string; columns: SurveyColumn[] },
) {
  return post<{ responseCount: number }>(
    `/api/events/${eventId}/survey`,
    body,
    '설문을 저장하지 못했습니다',
  );
}

export async function rebuildThemesRequest(eventId: string): Promise<SurveyThemes> {
  const out = await post<{ themes: SurveyThemes }>(
    `/api/events/${eventId}/survey/themes`,
    undefined,
    '주관식 답변을 요약하지 못했습니다',
  );
  return out.themes;
}

export async function rebuildOverviewRequest(): Promise<SurveyOverview> {
  const out = await post<{ overview: SurveyOverview }>(
    '/api/surveys/overview',
    undefined,
    '종합을 만들지 못했습니다',
  );
  return out.overview;
}
