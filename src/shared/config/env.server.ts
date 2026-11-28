import { z } from 'zod';

const serverSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  // GitHub Actions 작업(`scripts/*`)은 위 두 값만 주입받는다. 아래 값은 쓰는 쪽에서 확인한다.
  CARD_SIGNING_SECRET: z.string().min(1).optional(),
  GITHUB_DISPATCH_TOKEN: z.string().min(1).optional(),
  APP_BASE_URL: z.url().optional(),
});

/** 서버·스크립트에서만 호출한다. */
export function serverEnv() {
  return serverSchema.parse(process.env);
}
