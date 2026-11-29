import { expect, test } from 'vitest';
import { fakeGoogleFetch } from './fake-google.server';
import {
  emailFromIdToken,
  exchangeCode,
  GoogleApiError,
  GoogleReauthError,
  refreshAccessToken,
} from './oauth.server';

const TOKEN_URL = 'POST https://oauth2.googleapis.com/token';
const deps = (fetch: typeof globalThis.fetch) => ({
  fetch,
  clientId: 'cid-fake',
  clientSecret: 'cs-fake',
});

test('refresh token을 form으로 보내고 access token을 돌려준다', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN_URL]: () => Response.json({ access_token: 'at-fake', expires_in: 3599 }),
  });
  await expect(refreshAccessToken(deps(fetch), 'rt-fake')).resolves.toBe('at-fake');
  const [call] = fetch.calls;
  expect(call.headers['content-type']).toBe('application/x-www-form-urlencoded');
  expect(Object.fromEntries(new URLSearchParams(call.body))).toEqual({
    client_id: 'cid-fake',
    client_secret: 'cs-fake',
    refresh_token: 'rt-fake',
    grant_type: 'refresh_token',
  });
});

test('invalid_grant면 GoogleReauthError', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN_URL]: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
  });
  await expect(refreshAccessToken(deps(fetch), 'rt-fake')).rejects.toBeInstanceOf(
    GoogleReauthError,
  );
});

test.each([
  [400, { error: 'invalid_client', error_description: 'rt-fake' }],
  [500, 'rt-fake 서버 오류'],
])('그 밖의 %i는 GoogleApiError이고 메시지에 토큰이 없다', async (status, body) => {
  const fetch = fakeGoogleFetch({
    [TOKEN_URL]: () =>
      typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }),
  });
  const err = await refreshAccessToken(deps(fetch), 'rt-fake').catch((e) => e);
  expect(err).toBeInstanceOf(GoogleApiError);
  expect(err).not.toBeInstanceOf(GoogleReauthError);
  expect(err.status).toBe(status);
  expect(err.message).toBe(`Google API ${status}`);
  expect(err.message).not.toContain('rt-fake');
});

const idToken = (payload: object) =>
  `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.sig`;

test('emailFromIdToken은 base64url payload의 email을 읽는다', () => {
  // `?`·`>`가 들어가면 base64url과 base64의 글자가 달라진다.
  expect(emailFromIdToken(idToken({ email: 'contact.gdgbusan@gmail.com', n: '??>>' }))).toBe(
    'contact.gdgbusan@gmail.com',
  );
  expect(() => emailFromIdToken('broken')).toThrow();
});

test('exchangeCode는 승인 코드와 PKCE verifier를 보내고 토큰을 돌려준다', async () => {
  const fetch = fakeGoogleFetch({
    [TOKEN_URL]: () =>
      Response.json({ refresh_token: 'rt-fake', id_token: 'id-fake', scope: 's1 s2' }),
  });
  await expect(
    exchangeCode(deps(fetch), {
      code: 'code-fake',
      redirectUri: 'http://127.0.0.1:5000',
      codeVerifier: 'v-fake',
    }),
  ).resolves.toEqual({ refreshToken: 'rt-fake', idToken: 'id-fake', scope: 's1 s2' });
  expect(Object.fromEntries(new URLSearchParams(fetch.calls[0].body))).toEqual({
    client_id: 'cid-fake',
    client_secret: 'cs-fake',
    code: 'code-fake',
    redirect_uri: 'http://127.0.0.1:5000',
    code_verifier: 'v-fake',
    grant_type: 'authorization_code',
  });
});
