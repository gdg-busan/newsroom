import react from '@vitejs/plugin-react';
import { configDefaults, defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: { tsconfigPaths: true },
  test: {
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    include: [
      'src/**/*.test.{ts,tsx}',
      'functions/**/*.test.ts',
      'app/**/*.test.{ts,tsx}',
      'tests/rules/**/*.test.ts',
      'tests/e2e/**/*.test.ts',
    ],
    // rules 테스트는 에뮬레이터가 필요하므로 `pnpm test:rules`에서만 돌린다.
    exclude: process.env.FIRESTORE_EMULATOR_HOST
      ? [...configDefaults.exclude]
      : [...configDefaults.exclude, 'tests/rules/**'],
  },
});
