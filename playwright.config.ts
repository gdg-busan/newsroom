import { generateKeyPairSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
export const E2E_PROJECT_ID = 'demo-newsroom';

// `.env`의 실제 값이 테스트 앱에 섞이지 않게 `.env.example`의 키를 모두 빈 값으로 덮는다.
// Next는 이미 있는 환경 변수를 `.env`로 덮지 않는다. 빈 값이면 Claude·티켓타코·GitHub 호출은 쓰는 자리에서 거부된다.
const blank = Object.fromEntries(
  readFileSync('.env.example', 'utf8')
    .split('\n')
    .map((line) => line.match(/^([A-Z_]+)=/)?.[1])
    .filter((key): key is string => !!key)
    .map((key) => [key, '']),
);

// firebase-admin의 `cert()`는 개인 키 형식을 검사한다. 에뮬레이터는 키를 쓰지 않으므로 실행마다 만든 가짜 키를 준다.
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const serviceAccount = {
  project_id: E2E_PROJECT_ID,
  client_email: `e2e@${E2E_PROJECT_ID}.iam.gserviceaccount.com`,
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }),
};

const env = {
  ...blank,
  NEXT_PUBLIC_FIREBASE_API_KEY: 'e2e-api-key',
  NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: 'localhost',
  NEXT_PUBLIC_FIREBASE_PROJECT_ID: E2E_PROJECT_ID,
  NEXT_PUBLIC_FIREBASE_APP_ID: 'e2e-app-id',
  NEXT_PUBLIC_USE_EMULATORS: '1',
  FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify(serviceAccount),
  CARD_SIGNING_SECRET: 'e2e-card-secret',
  APP_BASE_URL: BASE_URL,
  FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
  FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  GCLOUD_PROJECT: E2E_PROJECT_ID,
  NEXT_TELEMETRY_DISABLED: '1',
};

export default defineConfig({
  testDir: 'tests/e2e',
  // 흐름 테스트가 시드 데이터를 바꾸므로 한 번에 하나씩 돈다.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // 다른 개발 서버(`next dev`)와 겹치지 않게 빌드한 앱을 따로 띄운다.
    command: `pnpm build && pnpm exec next start -p ${PORT}`,
    url: `${BASE_URL}/login`,
    env,
    timeout: 300_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'pipe',
  },
});
