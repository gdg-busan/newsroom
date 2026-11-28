import { afterEach, expect, test, vi } from 'vitest';
import { serverEnv } from './env.server';

const server = {
  FIREBASE_SERVICE_ACCOUNT_JSON: '{}',
  ANTHROPIC_API_KEY: 'k',
  CARD_SIGNING_SECRET: 's',
  GITHUB_DISPATCH_TOKEN: 't',
  APP_BASE_URL: 'https://example.com',
};

afterEach(() => vi.unstubAllEnvs());

test('서버 변수만 있으면 NEXT_PUBLIC_FIREBASE_* 없이도 읽는다', () => {
  for (const [k, v] of Object.entries(server)) vi.stubEnv(k, v);
  vi.stubEnv('NEXT_PUBLIC_FIREBASE_API_KEY', '');
  expect(serverEnv().ANTHROPIC_API_KEY).toBe('k');
});

test('필수 서버 변수가 없으면 던진다', () => {
  for (const [k, v] of Object.entries(server)) vi.stubEnv(k, v);
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  expect(() => serverEnv()).toThrow();
});
