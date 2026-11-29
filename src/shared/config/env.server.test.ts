import { afterEach, expect, test, vi } from 'vitest';
import {
  appBaseUrl,
  firebaseServiceAccountJson,
  githubApiUrl,
  githubDispatchToken,
  googlePhotosOrigin,
  serverEnv,
  ticketaApiKey,
} from './env.server';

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

test('작업 스크립트는 Firebase·Anthropic 변수만으로 읽는다', () => {
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '{}');
  vi.stubEnv('ANTHROPIC_API_KEY', 'k');
  expect(serverEnv().GITHUB_DISPATCH_TOKEN).toBeUndefined();
});

test('Vercel 전용 값이 없으면 접근자가 이름을 알려 주며 던진다', () => {
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '{}');
  vi.stubEnv('ANTHROPIC_API_KEY', 'k');
  vi.stubEnv('GITHUB_DISPATCH_TOKEN', '');
  expect(() => githubDispatchToken()).toThrow('GITHUB_DISPATCH_TOKEN');
  vi.stubEnv('GITHUB_DISPATCH_TOKEN', 't');
  expect(githubDispatchToken()).toBe('t');
});

test('티켓타코 키는 다른 서버 변수가 없어도 읽고, 없으면 null이다', () => {
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '');
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('TICKETA_API_KEY', '');
  expect(ticketaApiKey()).toBeNull();
  vi.stubEnv('TICKETA_API_KEY', 'ttsk_x');
  expect(ticketaApiKey()).toBe('ttsk_x');
});

test('게시 작업은 Anthropic 키 없이 Firebase·카드 변수만으로 읽는다', () => {
  vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '{}');
  vi.stubEnv('APP_BASE_URL', 'https://example.com');
  expect(firebaseServiceAccountJson()).toBe('{}');
  expect(appBaseUrl()).toBe('https://example.com');
  vi.stubEnv('APP_BASE_URL', 'not a url');
  expect(() => appBaseUrl()).toThrow();
  vi.stubEnv('FIREBASE_SERVICE_ACCOUNT_JSON', '');
  expect(() => firebaseServiceAccountJson()).toThrow('FIREBASE_SERVICE_ACCOUNT_JSON');
});

test('GitHub API 주소는 에뮬레이터 실행(E2E)에서만 바꿀 수 있고, 그 밖에는 api.github.com이다', () => {
  vi.stubEnv('GITHUB_API_URL', 'http://evil.example');
  vi.stubEnv('NEXT_PUBLIC_USE_EMULATORS', '');
  expect(githubApiUrl()).toBe('https://api.github.com');
  vi.stubEnv('GITHUB_API_URL', 'https://api.github.com.evil.example/');
  expect(githubApiUrl()).toBe('https://api.github.com');
  vi.stubEnv('NEXT_PUBLIC_USE_EMULATORS', '1');
  vi.stubEnv('GITHUB_API_URL', 'http://127.0.0.1:3101/');
  expect(githubApiUrl()).toBe('http://127.0.0.1:3101');
  vi.stubEnv('GITHUB_API_URL', '');
  expect(githubApiUrl()).toBe('https://api.github.com');
});

test('구글 포토 주소는 에뮬레이터 실행에서만 GOOGLE_PHOTOS_TEST_ORIGIN을 따른다', () => {
  vi.stubEnv('NEXT_PUBLIC_USE_EMULATORS', '');
  vi.stubEnv('GOOGLE_PHOTOS_TEST_ORIGIN', 'http://127.0.0.1:3102/');
  expect(googlePhotosOrigin('link')).toBe('https://photos.app.goo.gl');
  expect(googlePhotosOrigin('share')).toBe('https://photos.google.com');
  expect(googlePhotosOrigin('image')).toBe('https://lh3.googleusercontent.com');
  vi.stubEnv('NEXT_PUBLIC_USE_EMULATORS', '1');
  expect(googlePhotosOrigin('link')).toBe('http://127.0.0.1:3102');
  expect(googlePhotosOrigin('image')).toBe('http://127.0.0.1:3102');
  vi.stubEnv('GOOGLE_PHOTOS_TEST_ORIGIN', '');
  expect(googlePhotosOrigin('share')).toBe('https://photos.google.com');
});
