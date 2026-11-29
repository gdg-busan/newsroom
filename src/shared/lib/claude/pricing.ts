/** 설정에서 고르지 않았을 때 쓰는 모델. */
export const DEFAULT_MODEL = 'claude-opus-5-5';

type Rate = { inputPerMTok: number; outputPerMTok: number };
export type Price = Rate & { longPrompt?: Rate & { overTokens: number } };

/**
 * 모델 id별 $/MTok. 출처: https://platform.claude.com/docs/en/about-claude/pricing (2026-11-29 확인).
 * 새 모델은 가격을 확인해 여기에 더한다. 없는 모델은 아래 최고가로 계산한다.
 */
export const PRICES: Record<string, Price> = {
  'claude-fable-5-2': { inputPerMTok: 8, outputPerMTok: 40 },
  'claude-fable-5-1': { inputPerMTok: 10, outputPerMTok: 50 },
  'claude-fable-5': { inputPerMTok: 10, outputPerMTok: 50 },
  'claude-opus-5-5': { inputPerMTok: 4, outputPerMTok: 20 },
  'claude-opus-5': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-opus-4-8': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-opus-4-7': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-opus-4-6': { inputPerMTok: 5, outputPerMTok: 25 },
  'claude-sonnet-5-5': { inputPerMTok: 2, outputPerMTok: 10 },
  'claude-sonnet-5': { inputPerMTok: 2, outputPerMTok: 10 },
  'claude-sonnet-4-6': { inputPerMTok: 3, outputPerMTok: 15 },
  'claude-haiku-5-5': {
    inputPerMTok: 0.1,
    outputPerMTok: 0.5,
    longPrompt: { overTokens: 100_000, inputPerMTok: 0.5, outputPerMTok: 2.5 },
  },
  'claude-haiku-4-5': { inputPerMTok: 1, outputPerMTok: 5 },
};

const HIGHEST: Price = {
  inputPerMTok: Math.max(...Object.values(PRICES).map((p) => p.inputPerMTok)),
  outputPerMTok: Math.max(...Object.values(PRICES).map((p) => p.outputPerMTok)),
};

/** 가격표에 없는 모델은 최고가로 월 한도를 계산한다(2026-11-29 사용자 결정). */
export function priceOf(model: string): { price: Price; known: boolean } {
  const price = PRICES[model];
  return price ? { price, known: true } : { price: HIGHEST, known: false };
}
