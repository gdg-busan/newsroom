import { z } from 'zod';
import { DEFAULT_MODEL } from './pricing';
import { USAGE_KINDS, type UsageKind } from './usage';

/** 서버 측 fallbacks(`fallbacks: 'default'`) 지원이 확인된 모델. 그 밖의 모델에 보내면 400이 날 수 있다. */
export const FALLBACK_MODELS: readonly string[] = [
  'claude-fable-5-2',
  'claude-fable-5-1',
  'claude-opus-5-5',
  'claude-opus-5',
  'claude-sonnet-5-5',
];

const modelId = z.string().min(1);

/** `config/settings.claudeModels`. 저장값이 깨져도 읽을 수 있게 느슨하게 읽는다. */
export const claudeModelSettingsSchema = z
  .object({
    default: modelId.nullable().catch(null),
    byKind: z
      .record(z.string(), z.unknown())
      .catch({})
      .transform(
        (r) =>
          Object.fromEntries(
            USAGE_KINDS.flatMap((k) => (modelId.safeParse(r[k]).success ? [[k, r[k]]] : [])),
          ) as Partial<Record<UsageKind, string>>,
      ),
  })
  .catch(() => ({ default: null, byKind: {} }));
export type ClaudeModelSettings = z.infer<typeof claudeModelSettingsSchema>;

export const fallbackModelOf = (s: ClaudeModelSettings) => s.default ?? DEFAULT_MODEL;

export const modelFor = (kind: UsageKind, s: ClaudeModelSettings): string =>
  s.byKind[kind] ?? fallbackModelOf(s);

export const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];

/** 지원하면 그대로, 아니면 가장 가까운 낮은 값, 그것도 없으면 가장 가까운 높은 값. */
export function clampEffort(effort: string, supported: string[]): string {
  if (supported.includes(effort)) return effort;
  const i = EFFORTS.indexOf(effort);
  const lower = EFFORTS.slice(0, i)
    .reverse()
    .find((e) => supported.includes(e));
  return lower ?? EFFORTS.slice(i + 1).find((e) => supported.includes(e)) ?? effort;
}

/** `GET /api/claude/models`가 주는 모델 하나. `eligible`이 false인 작업 종류에는 고를 수 없다. */
export type ModelInfo = {
  id: string;
  displayName: string;
  createdAt: string;
  eligible: Record<UsageKind, boolean>;
  efforts: string[];
  priceKnown: boolean;
};
