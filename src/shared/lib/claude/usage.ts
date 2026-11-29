import { DEFAULT_MODEL, priceOf } from './pricing';

export const USAGE_KINDS = ['extract', 'eventPost', 'news', 'revise', 'survey'] as const;
export type UsageKind = (typeof USAGE_KINDS)[number];

/** 컬렉션 `usageLogs`의 문서. */
export type UsageLog = {
  id: string;
  at: string;
  kind: UsageKind;
  /** 그 시도에서 요청한 모델. 서버 측 fallback이 응답한 턴도 요청한 모델로 센다. 예전 기록은 `claude-opus-5-5`로 읽는다. */
  model: string;
  inputTokens: number;
  outputTokens: number;
  webSearches: number;
  costUsd: number;
};

export function usageLogFromDoc(id: string, data: Record<string, unknown>): UsageLog {
  const model = typeof data.model === 'string' && data.model ? data.model : DEFAULT_MODEL;
  return { ...(data as Omit<UsageLog, 'id' | 'model'>), id, model };
}

// 웹 검색 $10 / 1,000회. 출처: https://platform.claude.com/docs/en/about-claude/pricing (2026-11-28 확인)
export const WEB_SEARCH_PER_REQUEST = 0.01;

/** 요청 한 번의 비용. 프롬프트 길이 구간이 요청마다 정해지므로 턴마다 따로 계산해 더한다. */
export function costUsd(
  model: string,
  u: { inputTokens: number; outputTokens: number; webSearches: number },
): number {
  const { price } = priceOf(model);
  const rate =
    price.longPrompt && u.inputTokens > price.longPrompt.overTokens ? price.longPrompt : price;
  return (
    (u.inputTokens * rate.inputPerMTok + u.outputTokens * rate.outputPerMTok) / 1_000_000 +
    u.webSearches * WEB_SEARCH_PER_REQUEST
  );
}
