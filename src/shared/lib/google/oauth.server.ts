const TOKEN_URL = 'https://oauth2.googleapis.com/token';

/** refresh token이 철회·만료됐다(`invalid_grant`). 연결 스크립트를 다시 돌려야 한다. */
export class GoogleReauthError extends Error {
  constructor() {
    super('Google 연결을 다시 해야 합니다');
    this.name = 'GoogleReauthError';
  }
}

/** Google API 오류. 응답 본문에 토큰이 섞일 수 있어 메시지에는 상태 코드만 담는다. */
export class GoogleApiError extends Error {
  constructor(readonly status: number) {
    super(`Google API ${status}`);
    this.name = 'GoogleApiError';
  }
}

export type GoogleDeps = { fetch: typeof fetch; clientId: string; clientSecret: string };

async function tokenRequest(
  { fetch, clientId, clientSecret }: GoogleDeps,
  params: Record<string, string>,
): Promise<Record<string, unknown>> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
  });
  const body: Record<string, unknown> = await res.json().catch(() => ({}));
  if (res.ok) return body;
  if (body.error === 'invalid_grant') throw new GoogleReauthError();
  throw new GoogleApiError(res.status);
}

/** refresh token으로 access token을 받는다. 철회됐으면 `GoogleReauthError`. */
export async function refreshAccessToken(deps: GoogleDeps, refreshToken: string): Promise<string> {
  const body = await tokenRequest(deps, {
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });
  if (typeof body.access_token !== 'string') throw new GoogleApiError(200);
  return body.access_token;
}

/**
 * 승인 코드를 토큰으로 바꾼다. 이미 동의한 앱이면 Google이 refresh token을 주지 않을 수 있어
 * 그때 `refreshToken`은 빈 문자열이다(부르는 쪽이 확인한다).
 */
export async function exchangeCode(
  deps: GoogleDeps,
  { code, redirectUri, codeVerifier }: { code: string; redirectUri: string; codeVerifier: string },
): Promise<{ refreshToken: string; idToken: string; scope: string }> {
  const body = await tokenRequest(deps, {
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
    grant_type: 'authorization_code',
  });
  const str = (v: unknown) => (typeof v === 'string' ? v : '');
  return {
    refreshToken: str(body.refresh_token),
    idToken: str(body.id_token),
    scope: str(body.scope),
  };
}

/**
 * id token payload의 email을 읽는다. 서명은 검증하지 않는다. 토큰 엔드포인트에서 TLS로 직접 받은
 * 값만 넣기 때문이다.
 */
export function emailFromIdToken(idToken: string): string {
  const payload = idToken.split('.')[1] ?? '';
  let email: unknown;
  try {
    email = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).email;
  } catch {
    // 아래에서 같은 오류로 던진다.
  }
  if (typeof email !== 'string' || !email) throw new Error('id token에 email이 없습니다');
  return email;
}
