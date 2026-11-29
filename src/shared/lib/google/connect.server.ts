import { emailFromIdToken, exchangeCode, type GoogleDeps } from './oauth.server';
import type { GoogleConnection } from './tokens.server';

/** 메시지에 비밀이 없어 그대로 출력해도 되는 오류. */
export class ConnectGoogleError extends Error {}

type Target = { emulatorHost?: string; allowEmulator: boolean };

/** `FIRESTORE_EMULATOR_HOST`가 있으면 `--emulator` 없이는 중단한다. 스크립트가 승인 전에도 부른다. */
export function assertGoogleTarget({ emulatorHost, allowEmulator }: Target): void {
  if (emulatorHost && !allowEmulator)
    throw new ConnectGoogleError(
      `FIRESTORE_EMULATOR_HOST(${emulatorHost})가 설정돼 있어 중단합니다. 에뮬레이터에 쓰려면 --emulator를 넣으세요`,
    );
}

/** 승인 결과로 돌아온 주소의 쿼리에서 승인 코드를 꺼낸다. 교환 전에 state·오류·빈 코드를 막는다. */
export function authCodeFromCallback(q: URLSearchParams, state: string): string {
  if (q.get('state') !== state) throw new ConnectGoogleError('state가 맞지 않아 중단합니다');
  const error = q.get('error');
  if (error) throw new ConnectGoogleError(`승인되지 않았습니다: ${error}`);
  const code = q.get('code');
  if (!code) throw new ConnectGoogleError('승인 코드를 받지 못했습니다');
  return code;
}

/**
 * 개발 담당이 한 번 연결할 때 쓴다(`scripts/connect-google.ts`). 승인 코드를 토큰으로 바꾸고 계정이
 * `expectEmail`인지 확인한 뒤 저장한다. 돌려주는 줄에는 토큰을 담지 않는다.
 */
export async function connectGoogle(
  deps: GoogleDeps & { now: Date; save: (c: GoogleConnection) => Promise<void> },
  opts: Target & {
    code: string;
    redirectUri: string;
    codeVerifier: string;
    expectEmail: string;
  },
): Promise<string[]> {
  assertGoogleTarget(opts);
  const { refreshToken, idToken, scope } = await exchangeCode(deps, opts);
  let email: string;
  try {
    email = emailFromIdToken(idToken);
  } catch {
    throw new ConnectGoogleError('id token에서 계정 이메일을 읽지 못했습니다');
  }
  if (email.toLowerCase() !== opts.expectEmail.toLowerCase())
    throw new ConnectGoogleError(`${opts.expectEmail} 계정이 아닙니다: ${email}`);
  if (!refreshToken)
    throw new ConnectGoogleError(
      'refresh token을 받지 못했습니다. 앱 연결을 해제한 뒤 다시 시도해 주세요',
    );
  try {
    await deps.save({
      refreshToken,
      accountEmail: email,
      connectedAt: deps.now.toISOString(),
      status: 'ok',
      scopes: scope,
    });
  } catch {
    throw new ConnectGoogleError('연결을 저장하지 못했습니다. 다시 실행해 주세요');
  }
  // 대상 프로젝트는 스크립트가 승인 전에 보인다.
  return [`Google Calendar 연결됨: ${email}`];
}
