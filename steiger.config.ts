import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    // 초기에는 비어 있거나 한 곳에서만 쓰는 슬라이스가 생긴다. 계층 import 규칙은 그대로 둔다.
    files: ['./src/**'],
    rules: { 'fsd/insignificant-slice': 'off' },
  },
  {
    // app 계층의 providers 폴더는 설계된 구조다.
    files: ['./src/app/providers/**'],
    rules: { 'fsd/segments-by-purpose': 'off' },
  },
  {
    // 서버 전용 모듈(`*.server.ts`)은 클라이언트 번들에 실리지 않도록 slice index를 거치지 않고 직접 import한다.
    files: ['./src/**/*.server.ts'],
    rules: { 'fsd/no-public-api-sidestep': 'off' },
  },
  {
    // 엔티티 이름 `settings`는 Firestore 경로(`config/settings`)와 맞춘 것이다.
    files: ['./src/entities/**'],
    rules: { 'fsd/inconsistent-naming': 'off' },
  },
]);
