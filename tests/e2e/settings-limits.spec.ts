import { expect, type Page, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

test.beforeEach(async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
});

/** 하위 화면의 저장은 아래 저장 바 하나로 한다. */
const barSave = (page: Page) => page.getByRole('button', { name: '저장', exact: true });
const saved = (page: Page) => page.getByRole('status').filter({ hasText: '저장했습니다' });

async function open(page: Page, section: string, panel: string) {
  await page.goto(`/settings?section=${section}`);
  await expect(page.getByRole('heading', { level: 3, name: panel })).toBeVisible();
}

test('입력 제한: 범위 밖 값은 거부하고 저장한 값은 새로 고쳐도 남는다', async ({ page }) => {
  await open(page, 'quality', '입력 제한');
  const memo = page.getByLabel('운영진 메모 최대 글자 수');
  await memo.fill('100');
  await barSave(page).click();
  await expect(page.getByText('200 이상 10000 이하의 정수를 넣어 주세요')).toBeVisible();
  await expect(memo).toHaveAttribute('aria-invalid', 'true');

  await memo.fill('3000');
  await barSave(page).click();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('운영진 메모 최대 글자 수')).toHaveValue('3000');

  // 비우면 기본값으로 돌아간다.
  await page.getByLabel('운영진 메모 최대 글자 수').fill('');
  await barSave(page).click();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('운영진 메모 최대 글자 수')).toHaveValue('');
});

test('자동 일정: 저장한 일수는 새로 고쳐도 남고 범위 밖은 거부한다', async ({ page }) => {
  await open(page, 'automation', '자동 일정');
  const days = page.getByLabel('광고 일수');
  await days.fill('0');
  await barSave(page).click();
  await expect(page.getByText('1일부터 90일까지 정수로 넣어 주세요').first()).toBeVisible();

  await days.fill('30');
  await barSave(page).click();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('광고 일수')).toHaveValue('30');

  await page.getByLabel('광고 일수').fill('21');
  await barSave(page).click();
  await expect(saved(page)).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('광고 일수')).toHaveValue('21');
});

test('메뉴로 하위 화면을 옮기고, 저장하지 않은 변경이 있으면 먼저 묻는다', async ({ page }) => {
  await open(page, 'quality', '입력 제한');
  const menu = page.getByRole('navigation', { name: '설정 메뉴' });
  await expect(menu.getByRole('link', { name: '글 품질' })).toHaveAttribute('aria-current', 'page');

  await page.getByLabel('운영진 메모 최대 글자 수').fill('3000');
  const messages: string[] = [];
  page.once('dialog', (d) => {
    messages.push(d.message());
    void d.dismiss();
  });
  await menu.getByRole('link', { name: '자동화' }).click();
  expect(messages).toEqual(['저장하지 않은 변경이 있습니다. 이 화면을 떠날까요?']);
  await expect(page).toHaveURL(/section=quality$/);
  await expect(page.getByLabel('운영진 메모 최대 글자 수')).toHaveValue('3000');

  page.once('dialog', (d) => void d.accept());
  await menu.getByRole('link', { name: '자동화' }).click();
  await expect(page).toHaveURL(/section=automation$/);
  await expect(page.getByRole('heading', { level: 2, name: '자동화' })).toBeVisible();
  await expect(menu.getByRole('link', { name: '자동화' })).toHaveAttribute('aria-current', 'page');
});
