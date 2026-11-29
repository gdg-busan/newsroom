import { describe, expect, test } from 'vitest';
import { costUsd, usageLogFromDoc } from './usage';

const none = { inputTokens: 0, outputTokens: 0, webSearches: 0 };

describe('usage', () => {
  test('비용은 모델의 입력·출력 토큰 단가로 계산한다', () => {
    expect(
      costUsd('claude-opus-5-5', { ...none, inputTokens: 1_000_000, outputTokens: 100_000 }),
    ).toBeCloseTo(6);
    expect(
      costUsd('claude-sonnet-4-6', { ...none, inputTokens: 1_000_000, outputTokens: 100_000 }),
    ).toBeCloseTo(4.5);
  });

  test('가격표에 없는 모델은 최고가로 계산한다', () => {
    expect(
      costUsd('claude-new-9', { ...none, inputTokens: 1_000_000, outputTokens: 100_000 }),
    ).toBeCloseTo(15);
  });

  test('Haiku 5.5는 프롬프트가 100K 토큰을 넘으면 비싼 구간이다', () => {
    expect(
      costUsd('claude-haiku-5-5', { ...none, inputTokens: 100_000, outputTokens: 1_000_000 }),
    ).toBeCloseTo(0.01 + 0.5);
    expect(
      costUsd('claude-haiku-5-5', { ...none, inputTokens: 100_001, outputTokens: 1_000_000 }),
    ).toBeCloseTo(0.0500005 + 2.5);
  });

  test('웹 검색은 요청당 단가를 더한다', () => {
    expect(costUsd('claude-opus-5-5', { ...none, webSearches: 10 })).toBeCloseTo(0.1);
  });

  test('model이 없는 예전 사용량 기록은 claude-opus-5-5로 읽는다', () => {
    const old = {
      at: '2026-11-01T00:00:00Z',
      kind: 'news',
      inputTokens: 1,
      outputTokens: 2,
      webSearches: 0,
      costUsd: 0.1,
    };
    expect(usageLogFromDoc('a', old)).toEqual({ ...old, id: 'a', model: 'claude-opus-5-5' });
    expect(usageLogFromDoc('b', { ...old, model: 'claude-haiku-4-5' }).model).toBe(
      'claude-haiku-4-5',
    );
  });
});
