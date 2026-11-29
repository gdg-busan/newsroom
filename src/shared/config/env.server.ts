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
  GOOGLE_OAUTH_CLIENT_ID: z.string().min(1).optional(),
  GOOGLE_OAUTH_CLIENT_SECRET: z.string().min(1).optional(),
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
/** 없으면 `null`. 쓰는 쪽이 요청 주소 같은 다른 값으로 대신한다. */
export const appBaseUrlOrNull = (): string | null =>
  process.env.APP_BASE_URL ? appBaseUrl() : null;

/**
 * GitHub API 주소. dispatch 토큰을 이 주소로 보내므로 평소에는 `https://api.github.com`으로 고정한다.
 * 에뮬레이터 실행(`NEXT_PUBLIC_USE_EMULATORS=1`, E2E)에서만 `GITHUB_API_URL`(가짜 서버)을 따른다.
 */
export const githubApiUrl = (): string => {
  const override = process.env.GITHUB_API_URL;
  if (process.env.NEXT_PUBLIC_USE_EMULATORS !== '1' || !override) return 'https://api.github.com';
  return override.replace(/\/+$/, '');
};

/** 티켓타코 API 키. 없으면 `null`이고 연동 기능은 꺼진다. */
// 다른 서버 변수가 없어도 읽는다. 키가 없는 실행에서 연동을 건너뛰기 위해서다.
export const ticketaApiKey = (): string | null => process.env.TICKETA_API_KEY || null;

/** 웹훅 수신 경로의 비밀값. 없으면 `null`이고 웹훅 경로는 404를 돌려준다. */
export const ticketaWebhookSecret = (): string | null => process.env.TICKETA_WEBHOOK_SECRET || null;

/** Google OAuth 클라이언트(데스크톱 앱). 둘 중 하나라도 없으면 `null`이고 Google 연결은 없는 것으로 본다. */
export const googleOAuthClient = (): { clientId: string; clientSecret: string } | null => {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET;
  return clientId && clientSecret ? { clientId, clientSecret } : null;
};

const GOOGLE_PHOTOS_ORIGINS = {
  link: 'https://photos.app.goo.gl',
  share: 'https://photos.google.com',
  image: 'https://lh3.googleusercontent.com',
} as const;

/**
 * 구글 포토 공유 앨범의 주소(짧은 링크, 공유 페이지, 사진). 서버가 이 주소로만 요청하므로 평소에는 고정한다.
 * 에뮬레이터 실행(`NEXT_PUBLIC_USE_EMULATORS=1`, E2E)에서만 `GOOGLE_PHOTOS_TEST_ORIGIN`(가짜 서버)을 따른다.
 */
export const googlePhotosOrigin = (kind: keyof typeof GOOGLE_PHOTOS_ORIGINS): string => {
  const override = process.env.GOOGLE_PHOTOS_TEST_ORIGIN;
  if (process.env.NEXT_PUBLIC_USE_EMULATORS !== '1' || !override)
    return GOOGLE_PHOTOS_ORIGINS[kind];
  return override.replace(/\/+$/, '');
};
