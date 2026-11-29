import { describe, expect, test } from 'vitest';
import { canRun, monthSpentUsd } from './budget';
import type { UsageLog } from './usage';

const makeUsage = (o: Partial<UsageLog>): UsageLog => ({
  id: 'u',
  at: '2026-11-10T00:00:00Z',
  kind: 'extract',
  model: 'claude-opus-5-5',
  inputTokens: 0,
  outputTokens: 0,
  webSearches: 0,
  costUsd: 0,
  ...o,
});

describe('budget', () => {
  test('한도 80%를 넘으면 소식 글만 멈춘다', () => {
    expect(canRun('news', 80, 100)).toBe(false);
    expect(canRun('eventPost', 80, 100)).toBe(true);
    expect(canRun('eventPost', 100, 100)).toBe(false);
    expect(canRun('revise', 80, 100)).toBe(true);
    expect(canRun('revise', 100, 100)).toBe(false);
  });

  test('이번 달은 서울 시간 기준이다', () => {
    const logs = [
      makeUsage({ at: '2026-11-30T15:30:00Z', costUsd: 1 }),
      makeUsage({ at: '2026-11-30T14:00:00Z', costUsd: 2 }),
    ];
    expect(monthSpentUsd(logs, new Date('2026-12-01T03:00:00Z'))).toBe(1);
  });
});
