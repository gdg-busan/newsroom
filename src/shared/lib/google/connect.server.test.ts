import { expect, test, vi } from 'vitest';
import { authCodeFromCallback, ConnectGoogleError, connectGoogle } from './connect.server';
import { fakeGoogleFetch } from './fake-google.server';
import type { GoogleConnection } from './tokens.server';

const NOW = new Date('2026-11-29T00:00:00Z');
const GDG = 'contact.gdgbusan@gmail.com';
const idToken = (email: string) =>
  `h.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.sig`;

const setup = (token: { refresh_token?: string; id_token: string; scope?: string }) => {
  const fetch = fakeGoogleFetch({
    'POST https://oauth2.googleapis.com/token': () => Response.json(token),
  });
  const save = vi.fn(async (_c: GoogleConnection) => {});
  return {
    fetch,
    save,
    deps: { fetch, clientId: 'cid-fake', clientSecret: 'cs-fake', now: NOW, save },
  };
};
const opts = {
  code: 'code-fake',
  redirectUri: 'http://127.0.0.1:5000',
  codeVerifier: 'v-fake',
  allowEmulator: false,
  expectEmail: GDG,
};

test('이메일이 다르면 저장하지 않는다', async () => {
  const { deps, save } = setup({ refresh_token: 'rt-fake', id_token: idToken('other@gmail.com') });
  const err = await connectGoogle(deps, opts).catch((e) => e);
  expect(err).toBeInstanceOf(ConnectGoogleError);
  expect(err.message).toBe('contact.gdgbusan@gmail.com 계정이 아닙니다: other@gmail.com');
  expect(save).not.toHaveBeenCalled();
});

test('에뮬레이터 호스트가 있고 허용하지 않았으면 교환 요청도 하지 않는다', async () => {
  const { deps, fetch, save } = setup({ refresh_token: 'rt-fake', id_token: idToken(GDG) });
  await expect(connectGoogle(deps, { ...opts, emulatorHost: 'localhost:8080' })).rejects.toThrow(
    ConnectGoogleError,
  );
  expect(fetch.calls).toEqual([]);
  expect(save).not.toHaveBeenCalled();
});

test('refresh token이 없으면(동의 생략) 저장하지 않는다', async () => {
  const { deps, save } = setup({ id_token: idToken(GDG) });
  const err = await connectGoogle(deps, opts).catch((e) => e);
  expect(err).toBeInstanceOf(ConnectGoogleError);
  expect(err.message).toBe(
    'refresh token을 받지 못했습니다. 앱 연결을 해제한 뒤 다시 시도해 주세요',
  );
  expect(save).not.toHaveBeenCalled();
});

test('성공하면 연결을 저장하고 토큰 없는 줄을 돌려준다', async () => {
  const { deps, save } = setup({
    refresh_token: 'rt-fake',
    id_token: idToken(GDG),
    scope: 'a b',
  });
  const lines = await connectGoogle(deps, opts);
  expect(save).toHaveBeenCalledWith({
    refreshToken: 'rt-fake',
    accountEmail: GDG,
    connectedAt: NOW.toISOString(),
    status: 'ok',
    scopes: 'a b',
  });
  // 대상 프로젝트는 스크립트가 승인 전에 한 번만 보인다.
  expect(lines).toEqual(['Google Calendar 연결됨: contact.gdgbusan@gmail.com']);
});

test('id token에 email이 없으면 ConnectGoogleError이고 저장하지 않는다', async () => {
  const { deps, save } = setup({
    refresh_token: 'rt-fake',
    id_token: `h.${Buffer.from('{}').toString('base64url')}.sig`,
  });
  const err = await connectGoogle(deps, opts).catch((e) => e);
  expect(err).toBeInstanceOf(ConnectGoogleError);
  expect(err.message).toBe('id token에서 계정 이메일을 읽지 못했습니다');
  expect(save).not.toHaveBeenCalled();
});

test('authCodeFromCallback: state가 맞으면 code를 돌려준다', () => {
  expect(authCodeFromCallback(new URLSearchParams('state=s1&code=c1'), 's1')).toBe('c1');
});

test.each([
  ['state=s2&code=c1', 'state가 맞지 않아 중단합니다'],
  ['state=s1&error=access_denied', '승인되지 않았습니다: access_denied'],
  ['state=s1', '승인 코드를 받지 못했습니다'],
  ['state=s1&code=', '승인 코드를 받지 못했습니다'],
])('authCodeFromCallback(%s)는 ConnectGoogleError', (query, message) => {
  const run = () => authCodeFromCallback(new URLSearchParams(query), 's1');
  expect(run).toThrow(ConnectGoogleError);
  expect(run).toThrow(message);
});
