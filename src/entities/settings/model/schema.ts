import { z } from 'zod';

export const DEFAULT_NEWS_DOMAINS = [
  'blog.google',
  'developers.googleblog.com',
  'android-developers.googleblog.com',
  'firebase.blog',
  'ai.google.dev',
  'deepmind.google',
  'openai.com',
  'anthropic.com',
];

/** 경로 `config/settings` */
export const settingsSchema = z.object({
  allowlist: z.array(z.string()),
  bannedPhrases: z.array(z.string()),
  newsDomains: z.array(z.string()),
  monthlyCapUsd: z.number().default(100),
  /** 항목별 검증은 `effectiveLimits`가 읽을 때 한다. */
  limits: z.record(z.string(), z.unknown()).optional().catch(undefined),
  /** 항목별 검증은 `effectiveAutoSchedule`이 읽을 때 한다. */
  autoSchedule: z.record(z.string(), z.unknown()).optional().catch(undefined),
});
export type Settings = z.infer<typeof settingsSchema>;
