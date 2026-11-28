import { z } from 'zod';

const serverSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  CARD_SIGNING_SECRET: z.string().min(1),
  GITHUB_DISPATCH_TOKEN: z.string().min(1),
  APP_BASE_URL: z.url(),
});

/** 서버·스크립트에서만 호출한다. */
export function serverEnv() {
  return serverSchema.parse(process.env);
}
