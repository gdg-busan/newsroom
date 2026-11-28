import { expect, type Locator, type Page } from '@playwright/test';

/** `scripts/seed-emulator.ts`가 넣는 가상 데이터의 id. */
export const SEED = {
  operator: 'op@test.dev',
  eventId: 'e2e-builder-day',
  meetingId: 'e2e-meeting',
  approvedPostId: 'e2e-approved',
  draftPostId: 'e2e-draft',
} as const;

/**
 * Auth 에뮬레이터로 Google 로그인한다. 앱의 `signInWithPopup`이 여는 에뮬레이터 화면에서
 * 계정을 만들거나 고른다. 앱 코드에 테스트용 경로를 두지 않기 위해 실제 로그인 버튼을 쓴다.
 */
export async function loginAs(page: Page, email: string) {
  await page.goto('/login');
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Google 계정으로 로그인' }).click();
  const popup = await popupPromise;
  await popup.waitForLoadState();
  const existing = popup.getByText(email, { exact: true });
  if (await existing.isVisible().catch(() => false)) {
    await existing.click();
  } else {
    await popup.getByRole('button', { name: /add new account/i }).click();
    await popup.getByLabel('Email').fill(email);
    await popup.getByRole('button', { name: /sign in with google\.com/i }).click();
  }
  await popup.waitForEvent('close');
}

/** `Tab`만 눌러 `target`에 포커스가 갈 때까지 이동한다. 닿지 못하면 실패한다. */
export async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}
