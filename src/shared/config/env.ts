import { z } from 'zod';

const clientSchema = z.object({
  NEXT_PUBLIC_FIREBASE_API_KEY: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: z.string().min(1),
  NEXT_PUBLIC_FIREBASE_APP_ID: z.string().min(1),
  NEXT_PUBLIC_USE_EMULATORS: z.string().optional(),
});

const serverSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  CARD_SIGNING_SECRET: z.string().min(1),
  GITHUB_DISPATCH_TOKEN: z.string().min(1),
  APP_BASE_URL: z.url(),
});

// NEXT_PUBLIC_* 는 빌드 시 정적 참조만 인라인되므로 키를 하나씩 적는다.
export const clientEnv = clientSchema.parse({
  NEXT_PUBLIC_FIREBASE_API_KEY: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  NEXT_PUBLIC_USE_EMULATORS: process.env.NEXT_PUBLIC_USE_EMULATORS,
});

/** 서버·스크립트에서만 호출한다. */
export function serverEnv() {
  return serverSchema.parse(process.env);
}
