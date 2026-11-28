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
]);
