import { expect, test } from 'vitest';
import { OperatorError, verifyOperator } from './verify-operator.server';

const req = (auth?: string) =>
  new Request('http://x.test', { headers: auth ? { authorization: auth } : {} });
const deps = (decoded: { email?: string; email_verified?: boolean } | Error) => ({
  verifyIdToken: async () => {
    if (decoded instanceof Error) throw decoded;
    return decoded;
  },
  readAllowlist: async () => ['a@gdg.dev'],
});

test('토큰이 없으면 401', async () => {
  await expect(verifyOperator(req(), deps({}))).rejects.toMatchObject({ status: 401 });
});

test('무효한 토큰이면 401', async () => {
  const p = verifyOperator(req('Bearer bad'), deps(new Error('bad')));
  await expect(p).rejects.toBeInstanceOf(OperatorError);
  await expect(p).rejects.toMatchObject({ status: 401 });
});

test('허용 목록 밖이면 403', async () => {
  const p = verifyOperator(req('Bearer t'), deps({ email: 'x@test.dev', email_verified: true }));
  await expect(p).rejects.toMatchObject({ status: 403 });
});

test('이메일 미인증이면 403', async () => {
  const p = verifyOperator(req('Bearer t'), deps({ email: 'a@gdg.dev', email_verified: false }));
  await expect(p).rejects.toMatchObject({ status: 403 });
});

test('허용된 운영진이면 이메일을 돌려준다', async () => {
  const p = verifyOperator(req('Bearer t'), deps({ email: 'a@gdg.dev', email_verified: true }));
  await expect(p).resolves.toEqual({ email: 'a@gdg.dev' });
});
