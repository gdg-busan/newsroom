import { describe, expect, test } from 'vitest';
import { costUsd } from './usage';

describe('usage', () => {
  test('비용은 입력·출력 토큰 단가로 계산한다', () => {
    expect(costUsd({ inputTokens: 1_000_000, outputTokens: 100_000, webSearches: 0 })).toBeCloseTo(
      6,
    );
  });

  test('웹 검색은 요청당 단가를 더한다', () => {
    expect(costUsd({ inputTokens: 0, outputTokens: 0, webSearches: 10 })).toBeCloseTo(0.1);
  });
});
