import { expect, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

test('허용 목록 밖 계정은 운영진 로그인 안내를 본다', async ({ page }) => {
  await loginAs(page, 'visitor@example.com');
  await expect(page).toHaveURL(/\/login\?denied=1$/);
  // Next 라우트 안내(`__next-route-announcer__`)도 alert라 문구로 고른다.
  await expect(page.getByText('운영진 계정으로 로그인해 주세요')).toHaveRole('alert');
});

test('허용된 운영진은 「오늘」로 간다', async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { level: 1, name: '오늘' })).toBeVisible();
});
