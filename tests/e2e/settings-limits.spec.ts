import { expect, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

const SCREENS = '.superpowers/sdd/2026-11-28-editorial-redesign/task-24-screens';

test.beforeEach(async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { level: 2, name: '입력 제한' })).toBeVisible();
});

test('입력 제한: 범위 밖 값은 거부하고 저장한 값은 새로 고쳐도 남는다', async ({ page }) => {
  const memo = page.getByLabel('운영진 메모 최대 글자 수');
  await memo.fill('100');
  await limitsSave(page).click();
  await expect(page.getByText('200 이상 10000 이하의 정수를 넣어 주세요')).toBeVisible();
  await expect(memo).toHaveAttribute('aria-invalid', 'true');

  await memo.fill('3000');
  await limitsSave(page).click();
  await expect(sectionOf(page, '입력 제한').getByText('저장했습니다')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('운영진 메모 최대 글자 수')).toHaveValue('3000');

  // 비우면 기본값으로 돌아간다.
  await page.getByLabel('운영진 메모 최대 글자 수').fill('');
  await limitsSave(page).click();
  await expect(sectionOf(page, '입력 제한').getByText('저장했습니다')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('운영진 메모 최대 글자 수')).toHaveValue('');
});

test('자동 일정: 저장한 일수는 새로 고쳐도 남고 범위 밖은 거부한다', async ({ page }) => {
  const days = page.getByLabel('광고 일수');
  await days.fill('0');
  await scheduleSave(page).click();
  await expect(page.getByText('1일부터 90일까지 정수로 넣어 주세요').first()).toBeVisible();

  await days.fill('30');
  await scheduleSave(page).click();
  await expect(sectionOf(page, '자동 일정').getByText('저장했습니다')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('광고 일수')).toHaveValue('30');

  await page.getByLabel('광고 일수').fill('21');
  await scheduleSave(page).click();
  await expect(sectionOf(page, '자동 일정').getByText('저장했습니다')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('광고 일수')).toHaveValue('21');
});

test('설정 화면 캡처와 가로 넘침 없음', async ({ page }) => {
  for (const [name, width, height] of [
    ['1280', 1280, 900],
    ['390', 390, 844],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 2, name: '자동 일정' })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    expect(overflow).toBe(false);
    await page.screenshot({ path: `${SCREENS}/settings-${name}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/settings');
  await page
    .getByRole('navigation', { name: '설정 섹션' })
    .getByRole('link', { name: '입력 제한' })
    .click();
  await expect(page).toHaveURL(/#sec-limits$/);
});

const sectionOf = (page: import('@playwright/test').Page, name: string) =>
  page.getByRole('region', { name });
const limitsSave = (page: import('@playwright/test').Page) =>
  sectionOf(page, '입력 제한').getByRole('button', { name: '저장' });
const scheduleSave = (page: import('@playwright/test').Page) =>
  sectionOf(page, '자동 일정').getByRole('button', { name: '저장' });
