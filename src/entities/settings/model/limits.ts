import { z } from 'zod';

/** 항목: [최소, 최대]. 입력 폼이 이 범위 밖의 값을 거부하고, 읽을 때도 범위 밖이면 기본값을 쓴다. */
export const LIMIT_BOUNDS = {
  memoMaxChars: [200, 10000],
  styleSampleMaxChars: [500, 20000],
  styleSamplesPerChannel: [1, 20],
  reviseInstructionMaxChars: [100, 2000],
  bannedPhrasesMax: [10, 1000],
  newsDomainsMax: [5, 500],
} as const;
export type LimitKey = keyof typeof LIMIT_BOUNDS;
export type Limits = Record<LimitKey, number>;

export const DEFAULT_LIMITS: Limits = {
  memoMaxChars: 2000,
  styleSampleMaxChars: 4000,
  styleSamplesPerChannel: 5,
  reviseInstructionMaxChars: 500,
  bannedPhrasesMax: 200,
  newsDomainsMax: 100,
};

/** 저장은 느슨하다. 항목마다 없어도 되고, 잘못된 값은 읽을 때 걸러낸다. */
export const limitsSchema = z.record(z.string(), z.unknown());

/** 저장된 값 중 정수이고 범위 안인 항목만. 설정 화면이 입력칸에 채울 때도 쓴다. */
export function storedLimits(settings?: { limits?: unknown } | null): Partial<Limits> {
  const stored = z.record(z.string(), z.unknown()).safeParse(settings?.limits).data ?? {};
  const out: Partial<Limits> = {};
  for (const k of Object.keys(LIMIT_BOUNDS) as LimitKey[]) {
    const v = stored[k];
    const [min, max] = LIMIT_BOUNDS[k];
    if (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max) out[k] = v;
  }
  return out;
}

export const effectiveLimits = (settings?: { limits?: unknown } | null): Limits => ({
  ...DEFAULT_LIMITS,
  ...storedLimits(settings),
});
