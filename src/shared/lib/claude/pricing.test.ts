import { describe, expect, test } from 'vitest';
import { PRICES, priceOf } from './pricing';

describe('priceOf', () => {
  test('가격표에 있는 모델은 그 가격이다', () => {
    expect(priceOf('claude-sonnet-5-5')).toEqual({
      price: { inputPerMTok: 2, outputPerMTok: 10 },
      known: true,
    });
  });

  test('가격표에 없는 모델은 가격표의 최고가이고 known이 false다', () => {
    const { price, known } = priceOf('claude-new-9');
    expect(known).toBe(false);
    expect(price).toEqual({ inputPerMTok: 10, outputPerMTok: 50 });
    for (const p of Object.values(PRICES)) {
      expect(price.inputPerMTok).toBeGreaterThanOrEqual(p.inputPerMTok);
      expect(price.outputPerMTok).toBeGreaterThanOrEqual(p.outputPerMTok);
    }
  });
});
