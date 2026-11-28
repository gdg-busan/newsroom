import { z } from 'zod';

const serverSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  // GitHub Actions 작업(`scripts/*`)은 위 두 값만 주입받는다. 아래 값은 쓰는 쪽에서 확인한다.
  CARD_SIGNING_SECRET: z.string().min(1).optional(),
  GITHUB_DISPATCH_TOKEN: z.string().min(1).optional(),
  APP_BASE_URL: z.url().optional(),
  TICKETA_API_KEY: z.string().min(1).optional(),
});

/** 서버·스크립트에서만 호출한다. */
export function serverEnv() {
  return serverSchema.parse(process.env);
}

const required = (name: 'CARD_SIGNING_SECRET' | 'GITHUB_DISPATCH_TOKEN' | 'APP_BASE_URL') => () => {
  const value = serverEnv()[name];
  if (!value) throw new Error(`${name} 환경 변수가 필요합니다`);
  return value;
};

/** Vercel 서버에서만 쓰는 값. 없으면 쓰는 자리에서 바로 던진다. */
export const cardSigningSecret = required('CARD_SIGNING_SECRET');
export const githubDispatchToken = required('GITHUB_DISPATCH_TOKEN');
export const appBaseUrl = required('APP_BASE_URL');

/** 티켓타코 API 키. 없으면 `null`이고 연동 기능은 꺼진다. */
// 다른 서버 변수가 없어도 읽는다. 키가 없는 실행에서 연동을 건너뛰기 위해서다.
export const ticketaApiKey = (): string | null => process.env.TICKETA_API_KEY || null;
