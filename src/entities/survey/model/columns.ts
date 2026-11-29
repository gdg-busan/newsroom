import type { Survey, SurveyColumn, SurveyThemes } from './schema';

const SENSITIVE_HEADER =
  /이메일|email|성함|이름|연락처|전화|phone|번호|name|닉네임|소속|github|kakao|카카오|instagram|인스타/i;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;
const PHONE = /01[016789]-?\d{3,4}-?\d{4}/;

/** 규칙으로 항상 `exclude`인 열: 타임스탬프, 개인정보 제목, 값의 절반 이상이 이메일·전화 형식인 열. */
export function forcedExclude(header: string, values: string[]): boolean {
  if (/타임스탬프|timestamp/i.test(header) || SENSITIVE_HEADER.test(header)) return true;
  const filled = values.map((v) => v.trim()).filter(Boolean);
  if (filled.length === 0) return false;
  const hits = filled.filter((v) => EMAIL.test(v) || PHONE.test(v)).length;
  return hits * 2 >= filled.length;
}

/** Claude에 보내는 열 요약. 응답 원문은 값 종류가 10개 이하일 때만 `distinct`로 담는다. */
export function columnDigest(header: string, values: string[]) {
  const filled = values.map((v) => v.trim()).filter(Boolean);
  const distinct = [...new Set(filled)];
  const avgLength = filled.length
    ? Math.round(filled.reduce((s, v) => s + v.length, 0) / filled.length)
    : 0;
  return {
    header,
    count: filled.length,
    // 값이 모두 다르면(2개 이상) 식별자일 수 있어 원문을 보내지 않는다.
    ...(distinct.length <= 10 && !(filled.length >= 2 && distinct.length === filled.length)
      ? { distinct }
      : {}),
    avgLength,
  };
}

export function opsLabelOf(header: string): string | undefined {
  return /\[([^\]]+)\]/.exec(header)?.[1]?.trim();
}

/** 행(열 순서)을 `{ 열번호: 값 }`으로 바꾼다. `exclude` 열·대응 없는 점수·빈 값은 키를 뺀다. */
export function normalizeResponses(
  rows: string[][],
  columns: SurveyColumn[],
): Record<string, number | string>[] {
  return rows.map((row) => {
    const out: Record<string, number | string> = {};
    columns.forEach((col, i) => {
      if (col.kind === 'exclude') return;
      const v = (row[i] ?? '').trim();
      if (!v) return;
      if (col.kind === 'scale') {
        const score = col.scale?.[v];
        if (score !== undefined) out[String(i)] = score;
      } else {
        // 답변 속 이메일·전화번호는 저장하지 않는다.
        const clean = stripContacts(v).trim();
        if (clean) out[String(i)] = clean;
      }
    });
    return out;
  });
}

const TEXT_LIMIT = 300;

/** JSON 길이가 `maxBytes`를 넘으면 주관식 답을 300자로 자르고 `truncated`를 켠다. */
export function fitToDocLimit(survey: Survey, maxBytes = 900_000): Survey {
  if (new TextEncoder().encode(JSON.stringify(survey)).length <= maxBytes) return survey;
  const textKeys = new Set(
    survey.columns.flatMap((c, i) => (c.kind === 'text' ? [String(i)] : [])),
  );
  const responses = survey.responses.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [
        k,
        textKeys.has(k) && typeof v === 'string' ? v.slice(0, TEXT_LIMIT) : v,
      ]),
    ),
  );
  return { ...survey, responses, truncated: true };
}

export function themesToSummaryText(t: SurveyThemes): string {
  const block = (title: string, lines: string[]) => [title, ...lines.map((l) => `- ${l}`), ''];
  const themed = (list: SurveyThemes['good']) =>
    list.map((x) => `${x.keyword}: ${x.summary} (${x.count}명)`);
  return [
    ...block('우수 평가', themed(t.good)),
    ...block('개선 요청', themed(t.improve)),
    ...block('희망 주제', themed(t.topics)),
    ...block('운영 시사점', t.insights),
  ]
    .join('\n')
    .trim();
}

export function stripContacts(text: string): string {
  return text.replace(new RegExp(EMAIL.source, 'g'), '').replace(new RegExp(PHONE.source, 'g'), '');
}
