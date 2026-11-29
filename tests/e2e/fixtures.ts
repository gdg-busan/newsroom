import { expect, type Locator, type Page } from '@playwright/test';

/** `scripts/seed-emulator.ts`가 넣는 가상 데이터의 id. 행사 글은 운영과 같은 고정 id(`stagePostId`)를 쓴다. */
export const SEED = {
  operator: 'op@test.dev',
  eventId: 'e2e-builder-day',
  meetingId: 'e2e-meeting',
  approvedPostId: 'e2e-builder-day__recruitOpen',
  countdownPostId: 'e2e-builder-day__countdown_d7',
  draftPostId: 'e2e-builder-day__dayBefore',
  layoutPostId: 'e2e-builder-day__speakerCall',
  deleteEventId: 'e2e-delete-event',
  deleteMeetingId: 'e2e-delete-meeting',
  deleteDraftPostId: 'e2e-delete-event__speakerCall',
  deletePostedPostId: 'e2e-delete-event__review',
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
  const closed = popup.waitForEvent('close');
  // 에뮬레이터는 계정 목록을 HTML에 담아 보내고, 끝의 스크립트가 클릭 처리기를 붙인다. `waitForURL`이 load까지 기다리므로 그 뒤에는 목록과 처리기가 다 있다.
  await popup.waitForURL(/\/emulator\/auth\/handler/);
  const existing = popup.getByRole('listitem').filter({ hasText: email });
  if ((await existing.count()) > 0) {
    await existing.click();
  } else {
    await popup.getByRole('button', { name: /add new account/i }).click();
    await popup.getByLabel('Email').fill(email);
    await popup.getByRole('button', { name: /sign in with google\.com/i }).click();
  }
  await closed;
}

/** `Tab`만 눌러 `target`에 포커스가 갈 때까지 이동한다. 닿지 못하면 실패한다. */
export async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) return;
    await page.keyboard.press('Tab');
  }
  await expect(target).toBeFocused();
}
