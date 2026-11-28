import { z } from 'zod';

const serverSchema = z.object({
  FIREBASE_SERVICE_ACCOUNT_JSON: z.string().min(1),
  ANTHROPIC_API_KEY: z.string().min(1),
  // 아래 값은 작업마다 필요한 것만 주입한다. 쓰는 쪽의 접근자가 확인한다.
  CARD_SIGNING_SECRET: z.string().min(1).optional(),
  GITHUB_DISPATCH_TOKEN: z.string().min(1).optional(),
  APP_BASE_URL: z.url().optional(),
  TICKETA_API_KEY: z.string().min(1).optional(),
  TICKETA_WEBHOOK_SECRET: z.string().min(1).optional(),
});

/** 서버·스크립트에서만 호출한다. */
export function serverEnv() {
  return serverSchema.parse(process.env);
}

type RequiredKey =
  | 'FIREBASE_SERVICE_ACCOUNT_JSON'
  | 'CARD_SIGNING_SECRET'
  | 'GITHUB_DISPATCH_TOKEN'
  | 'APP_BASE_URL';

// 자기 변수만 확인한다. 게시 작업처럼 Anthropic 키가 없는 실행에서도 필요한 값만 읽기 위해서다.
const required = (name: RequiredKey) => () => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} 환경 변수가 필요합니다`);
  // 값이 있으므로 optional 스키마도 문자열을 돌려준다. 형식(예: URL)은 스키마가 검사한다.
  return serverSchema.shape[name].parse(value) as string;
};

export const firebaseServiceAccountJson = required('FIREBASE_SERVICE_ACCOUNT_JSON');
/** Vercel 서버와 게시 작업에서 쓰는 값. 없으면 쓰는 자리에서 바로 던진다. */
export const cardSigningSecret = required('CARD_SIGNING_SECRET');
export const githubDispatchToken = required('GITHUB_DISPATCH_TOKEN');
export const appBaseUrl = required('APP_BASE_URL');

/**
 * GitHub API 주소. 기본은 `https://api.github.com`이고, E2E는 dispatch를 받는 로컬 가짜 서버를 준다.
 * GitHub Actions 실행기도 같은 이름(`GITHUB_API_URL`)으로 이 값을 넣는다.
 */
export const githubApiUrl = (): string =>
  (process.env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');

/** 티켓타코 API 키. 없으면 `null`이고 연동 기능은 꺼진다. */
// 다른 서버 변수가 없어도 읽는다. 키가 없는 실행에서 연동을 건너뛰기 위해서다.
export const ticketaApiKey = (): string | null => process.env.TICKETA_API_KEY || null;

/** 웹훅 수신 경로의 비밀값. 없으면 `null`이고 웹훅 경로는 404를 돌려준다. */
export const ticketaWebhookSecret = (): string | null => process.env.TICKETA_WEBHOOK_SECRET || null;
