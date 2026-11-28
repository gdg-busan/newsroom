import { z } from 'zod';

/** 경로 `config/settings` */
export const settingsSchema = z.object({
  allowlist: z.array(z.string()),
  bannedPhrases: z.array(z.string()),
  newsDomains: z.array(z.string()),
  monthlyCapUsd: z.number().default(100),
});
export type Settings = z.infer<typeof settingsSchema>;
