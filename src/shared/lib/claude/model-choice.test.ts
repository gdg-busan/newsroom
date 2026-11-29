import { describe, expect, test } from 'vitest';
import { clampEffort, claudeModelSettingsSchema, FALLBACK_MODELS, modelFor } from './model-choice';
import { DEFAULT_MODEL } from './pricing';

describe('modelFor', () => {
  test('작업 종류에 고른 모델이 있으면 그 모델이다', () => {
    expect(
      modelFor('news', { default: 'claude-opus-5', byKind: { news: 'claude-haiku-5-5' } }),
    ).toBe('claude-haiku-5-5');
  });

  test('작업 종류에 없으면 기본 모델, 기본 모델도 없으면 claude-opus-5-5다', () => {
    expect(modelFor('news', { default: 'claude-opus-5', byKind: {} })).toBe('claude-opus-5');
    expect(modelFor('news', { default: null, byKind: {} })).toBe(DEFAULT_MODEL);
    expect(DEFAULT_MODEL).toBe('claude-opus-5-5');
  });
});

describe('claudeModelSettingsSchema', () => {
  test('저장값이 없거나 깨져도 기본값으로 읽는다', () => {
    expect(claudeModelSettingsSchema.parse(undefined)).toEqual({ default: null, byKind: {} });
    expect(claudeModelSettingsSchema.parse('x')).toEqual({ default: null, byKind: {} });
  });

  test('작업 종류가 아니거나 문자열이 아닌 항목만 버린다', () => {
    expect(
      claudeModelSettingsSchema.parse({
        default: 3,
        byKind: { news: 'claude-sonnet-5-5', revise: 1, other: 'claude-opus-5', survey: '' },
      }),
    ).toEqual({ default: null, byKind: { news: 'claude-sonnet-5-5' } });
  });
});

describe('clampEffort', () => {
  test('지원하면 그대로, 아니면 가장 가까운 낮은 값이다', () => {
    expect(clampEffort('high', ['low', 'medium', 'high'])).toBe('high');
    expect(clampEffort('high', ['low', 'medium'])).toBe('medium');
    expect(clampEffort('medium', ['low', 'high'])).toBe('low');
  });

  test('낮은 값이 없으면 가장 가까운 높은 값이다', () => {
    expect(clampEffort('medium', ['high', 'max'])).toBe('high');
  });
});

test('fallbacks 지원 모델 목록', () => {
  expect([...FALLBACK_MODELS].sort()).toEqual([
    'claude-fable-5-1',
    'claude-fable-5-2',
    'claude-opus-5',
    'claude-opus-5-5',
    'claude-sonnet-5-5',
  ]);
});
