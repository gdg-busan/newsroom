import { afterEach, expect, test, vi } from 'vitest';

const connectFirestoreEmulator = vi.fn();
const connectAuthEmulator = vi.fn();
vi.mock('firebase/app', () => ({ getApps: () => [], initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => ({ getFirestore: () => ({}), connectFirestoreEmulator }));
vi.mock('firebase/auth', () => ({ getAuth: () => ({}), connectAuthEmulator }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

async function initWith(flag: string) {
  for (const k of ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID']) {
    vi.stubEnv(`NEXT_PUBLIC_FIREBASE_${k}`, 'x');
  }
  vi.stubEnv('NEXT_PUBLIC_USE_EMULATORS', flag);
  vi.resetModules();
  (await import('./client')).getDb();
}

test.each(['0', '', 'false'])(
  'NEXT_PUBLIC_USE_EMULATORS=%j이면 에뮬레이터에 붙지 않는다',
  async (flag) => {
    await initWith(flag);
    expect(connectFirestoreEmulator).not.toHaveBeenCalled();
    expect(connectAuthEmulator).not.toHaveBeenCalled();
  },
);

test('NEXT_PUBLIC_USE_EMULATORS=1이면 에뮬레이터에 붙는다', async () => {
  await initWith('1');
  expect(connectFirestoreEmulator).toHaveBeenCalledOnce();
  expect(connectAuthEmulator).toHaveBeenCalledOnce();
});
