import { beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  fetch: vi.fn(),
  doc: {} as Record<string, unknown>,
}));
vi.mock('@/features/auth/api/verify-operator.server', () => {
  class OperatorError extends Error {
    constructor(
      readonly status: 401 | 403,
      message: string,
    ) {
      super(message);
    }
  }
  return { OperatorError, verifyOperator: mocks.verifyOperator };
});
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => ({
    doc: () => ({
      get: async () => ({ data: () => structuredClone(mocks.doc) }),
      set: async (patch: Record<string, unknown>) => void Object.assign(mocks.doc, patch),
    }),
  }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { DELETE, GET, POST } from './route';

const stored = {
  userId: 'ig1',
  username: 'gdgbusan',
  token: 'secret-token',
  expiresAt: '2027-01-01T00:00:00.000Z',
  refreshedAt: '2026-11-01T00:00:00.000Z',
  refreshFailedAt: null,
};
const authedRequest = (path: string, init?: RequestInit) =>
  new Request(`http://x.test${path}`, { ...init, headers: { authorization: 'Bearer id' } });

beforeEach(() => {
  vi.resetAllMocks();
  for (const k of Object.keys(mocks.doc)) delete mocks.doc[k];
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  vi.stubGlobal('fetch', mocks.fetch);
});

test('토큰은 응답에 담기지 않는다', async () => {
  Object.assign(mocks.doc, { instagram: stored, threads: null });
  const res = await GET(authedRequest('/api/meta/connection'));
  expect(res.headers.get('cache-control')).toBe('no-store');
  const body = await res.json();
  expect(JSON.stringify(body)).not.toContain('token');
  expect(body).toEqual({
    instagram: { username: 'gdgbusan', expiresAt: stored.expiresAt, refreshFailedAt: null },
    threads: null,
  });
});

test('운영진이 아니면 거부한다', async () => {
  mocks.verifyOperator.mockRejectedValue(new OperatorError(403, '운영진 계정이 아닙니다'));
  expect((await GET(authedRequest('/api/meta/connection'))).status).toBe(403);
  expect(
    (await POST(authedRequest('/api/meta/connection', { method: 'POST', body: '{}' }))).status,
  ).toBe(403);
});

test('연결하면 me로 계정을 확인해 저장하고 이름과 만료 시각만 돌려준다', async () => {
  vi.useFakeTimers({ now: new Date('2026-11-28T00:00:00Z'), toFake: ['Date'] });
  mocks.fetch.mockResolvedValue(Response.json({ id: 'th1', username: 'gdgbusan' }));
  const res = await POST(
    authedRequest('/api/meta/connection', {
      method: 'POST',
      body: JSON.stringify({ platform: 'threads', token: ' new-token ' }),
    }),
  );
  vi.useRealTimers();
  const text = await res.clone().text();
  expect(res.status).toBe(200);
  expect(text).not.toContain('token');
  expect(await res.json()).toEqual({ username: 'gdgbusan', expiresAt: '2027-01-27T00:00:00.000Z' });
  const url = new URL(mocks.fetch.mock.calls[0][0]);
  expect(`${url.origin}${url.pathname}`).toBe('https://graph.threads.com/v1.0/me');
  expect(url.searchParams.get('fields')).toBe('id,username');
  expect(mocks.doc.threads).toEqual({
    userId: 'th1',
    username: 'gdgbusan',
    token: 'new-token',
    expiresAt: '2027-01-27T00:00:00.000Z',
    refreshedAt: '2026-11-28T00:00:00.000Z',
    refreshFailedAt: null,
  });
});

test('인스타그램은 계정 ID를 조회해 확인하고 만료 없이 저장한다', async () => {
  mocks.fetch.mockResolvedValue(Response.json({ id: '17840000000000000', username: 'gdgbusan' }));
  const res = await POST(
    authedRequest('/api/meta/connection', {
      method: 'POST',
      body: JSON.stringify({
        platform: 'instagram',
        token: 'EAAfake',
        accountId: '17840000000000000',
      }),
    }),
  );
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({ username: 'gdgbusan', expiresAt: null });
  const url = new URL(mocks.fetch.mock.calls[0][0]);
  expect(`${url.origin}${url.pathname}`).toBe('https://graph.facebook.com/v27.0/17840000000000000');
  expect(url.searchParams.get('fields')).toBe('id,username');
  expect(mocks.doc.instagram).toMatchObject({ userId: '17840000000000000', expiresAt: null });
});

test('인스타그램 계정 ID가 응답과 다르면 저장하지 않고 400', async () => {
  mocks.fetch.mockResolvedValue(Response.json({ id: '999', username: 'other' }));
  const res = await POST(
    authedRequest('/api/meta/connection', {
      method: 'POST',
      body: JSON.stringify({ platform: 'instagram', token: 't', accountId: '17840000000000000' }),
    }),
  );
  expect(res.status).toBe(400);
  expect(mocks.doc.instagram).toBeUndefined();
});

test('토큰이 틀리면 저장하지 않고 400과 한국어 사유를 돌려준다', async () => {
  mocks.fetch.mockResolvedValue(
    Response.json({ error: { message: 'Invalid OAuth access token', code: 190 } }, { status: 400 }),
  );
  const res = await POST(
    authedRequest('/api/meta/connection', {
      method: 'POST',
      body: JSON.stringify({ platform: 'instagram', token: 'bad', accountId: '1' }),
    }),
  );
  expect(res.status).toBe(400);
  expect((await res.json()).error).toMatch(/토큰/);
  expect(mocks.doc.instagram).toBeUndefined();
});

test('플랫폼이나 토큰이 없으면 400', async () => {
  for (const body of [
    { platform: 'facebook', token: 't' },
    { platform: 'threads', token: ' ' },
    { platform: 'instagram', token: 't' },
    { platform: 'instagram', token: 't', accountId: 'abc' },
  ]) {
    const res = await POST(
      authedRequest('/api/meta/connection', { method: 'POST', body: JSON.stringify(body) }),
    );
    expect(res.status).toBe(400);
  }
  expect(mocks.fetch).not.toHaveBeenCalled();
});

test('연결 해제는 해당 플랫폼만 비운다', async () => {
  Object.assign(mocks.doc, { instagram: stored, threads: { ...stored, userId: 'th1' } });
  const res = await DELETE(
    authedRequest('/api/meta/connection', {
      method: 'DELETE',
      body: JSON.stringify({ platform: 'instagram' }),
    }),
  );
  expect(res.status).toBe(200);
  expect(mocks.doc.instagram).toBeNull();
  expect(mocks.doc.threads).toMatchObject({ userId: 'th1' });
});
