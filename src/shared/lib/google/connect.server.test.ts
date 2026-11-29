import { expect, test, vi } from 'vitest';
import { ConnectGoogleError, connectGoogle } from './connect.server';
import { fakeGoogleFetch } from './fake-google.server';
import type { GoogleConnection } from './tokens.server';

const NOW = new Date('2026-11-29T00:00:00Z');
const GDG = 'contact.gdgbusan@gmail.com';
const idToken = (email: string) =>
  `h.${Buffer.from(JSON.stringify({ email })).toString('base64url')}.sig`;

const setup = (token: { refresh_token?: string; id_token: string }) => {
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
  projectId: 'p1',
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
  const { deps, save } = setup({ refresh_token: 'rt-fake', id_token: idToken(GDG) });
  const lines = await connectGoogle(deps, opts);
  expect(save).toHaveBeenCalledWith({
    refreshToken: 'rt-fake',
    accountEmail: GDG,
    connectedAt: NOW.toISOString(),
    status: 'ok',
  });
  expect(lines).toEqual([
    '대상 Firebase 프로젝트: p1',
    'Google Calendar 연결됨: contact.gdgbusan@gmail.com',
  ]);
});
