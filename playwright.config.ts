import { generateKeyPairSync } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig, devices } from '@playwright/test';
import { blankEnvKeys, DISPATCH_STUB_PORT, GOOGLE_PHOTOS_STUB_PORT } from './tests/e2e/env-keys';

const PORT = 3100;
const BASE_URL = `http://localhost:${PORT}`;
const E2E_PROJECT_ID = 'demo-newsroom';

// `.env*`의 실제 값이 테스트 앱에 섞이지 않게, Next가 읽는 env 파일들의 키를 모두 빈 값으로 덮는다(이름만 쓴다).
// Next는 이미 있는 환경 변수를 env 파일로 덮지 않는다. 빈 값이면 Claude·티켓타코·GitHub 호출은 쓰는 자리에서 거부된다.
const ENV_FILES = [
  '.env.example',
  '.env',
  '.env.local',
  '.env.production',
  '.env.production.local',
];
const blank = blankEnvKeys(
  ENV_FILES.filter((f) => existsSync(f)).map((f) => readFileSync(f, 'utf8')),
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
  // 글 생성 dispatch는 실제 GitHub 대신 가짜 서버(`tests/e2e/dispatch-stub.mjs`)가 받는다.
  GITHUB_DISPATCH_TOKEN: 'e2e-dispatch-token',
  GITHUB_API_URL: `http://127.0.0.1:${DISPATCH_STUB_PORT}`,
  // 앨범 링크·공유 페이지·사진 주소는 가짜 구글 포토(`tests/e2e/google-photos-stub.mjs`)로 보낸다.
  GOOGLE_PHOTOS_TEST_ORIGIN: `http://127.0.0.1:${GOOGLE_PHOTOS_STUB_PORT}`,
  // 개발 서버와 배포 빌드의 `.next`를 덮지 않는다.
  NEXT_DIST_DIR: '.next/e2e',
};

export default defineConfig({
  testDir: 'tests/e2e',
  // 같은 폴더의 `*.test.ts`는 Vitest 단위 테스트다.
  testMatch: '**/*.spec.ts',
  // 흐름 테스트가 시드 데이터를 바꾸므로 한 번에 하나씩 돈다.
  workers: 1,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: BASE_URL,
    locale: 'ko-KR',
    // 날짜·시각 입력칸의 표시 형식은 브라우저 UI 언어를 따른다. 운영진의 한국어 Chrome과 같게 둔다.
    // 기본 headless shell은 언어 설정을 무시하므로(2026-11-28 확인: `12/04/2026, 07:30 PM`) 전체 Chromium을 쓴다.
    launchOptions: { args: ['--lang=ko-KR'] },
    timezoneId: 'Asia/Seoul',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], channel: 'chromium' } }],
  webServer: [
    {
      command: 'node tests/e2e/dispatch-stub.mjs',
      url: `http://127.0.0.1:${DISPATCH_STUB_PORT}/`,
      env: { PORT: String(DISPATCH_STUB_PORT) },
      reuseExistingServer: false,
    },
    {
      command: 'node tests/e2e/google-photos-stub.mjs',
      url: `http://127.0.0.1:${GOOGLE_PHOTOS_STUB_PORT}/`,
      env: { PORT: String(GOOGLE_PHOTOS_STUB_PORT) },
      reuseExistingServer: false,
    },
    {
      // 다른 개발 서버(`next dev`)와 겹치지 않게 빌드한 앱을 따로 띄운다.
      command: `pnpm build && pnpm exec next start -p ${PORT}`,
      url: `${BASE_URL}/login`,
      env,
      timeout: 300_000,
      // 3100에 떠 있는 다른 서버(예전 빌드·다른 환경 변수)를 쓰지 않는다. 이미 떠 있으면 실패한다.
      reuseExistingServer: false,
      stdout: 'pipe',
    },
  ],
});
