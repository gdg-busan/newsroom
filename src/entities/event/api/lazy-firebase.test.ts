import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => vi.unstubAllEnvs());

test('환경 변수 없이 import해도 던지지 않고, 호출할 때만 던진다', async () => {
  for (const k of [
    'NEXT_PUBLIC_FIREBASE_API_KEY',
    'NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN',
    'NEXT_PUBLIC_FIREBASE_PROJECT_ID',
    'NEXT_PUBLIC_FIREBASE_APP_ID',
  ]) {
    vi.stubEnv(k, undefined as unknown as string);
  }
  vi.resetModules();
  await expect(import('@/entities/event')).resolves.toBeDefined();
  const { getDb } = await import('@/shared/lib/firebase');
  expect(() => getDb()).toThrow(/NEXT_PUBLIC_FIREBASE_API_KEY/);
}, 20_000);
