export type UsageKind = 'extract' | 'eventPost' | 'news' | 'revise' | 'survey';

/** 컬렉션 `usageLogs`의 문서. */
export type UsageLog = {
  id: string;
  at: string;
  kind: UsageKind;
  inputTokens: number;
  outputTokens: number;
  webSearches: number;
  costUsd: number;
};

export const PRICE = {
  inputPerMTok: 4,
  outputPerMTok: 20,
  // 웹 검색 $10 / 1,000회. 출처: https://platform.claude.com/docs/en/about-claude/pricing (2026-11-28 확인)
  webSearchPerRequest: 0.01,
};

export function costUsd(u: {
  inputTokens: number;
  outputTokens: number;
  webSearches: number;
}): number {
  return (
    (u.inputTokens * PRICE.inputPerMTok + u.outputTokens * PRICE.outputPerMTok) / 1_000_000 +
    u.webSearches * PRICE.webSearchPerRequest
  );
}
