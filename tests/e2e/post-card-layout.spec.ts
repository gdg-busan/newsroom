import { expect, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

// 시드 글을 고치는 흐름이라 다시 시도하면 바뀐 데이터에서 돌게 된다. 다시 시도하지 않는다.
test.describe.configure({ retries: 0 });

test('글 상세에서 카드 틀을 바꿔 저장하면 미리보기 이미지가 새로 그려진다', async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/posts/${SEED.layoutPostId}`);

  const card = page.getByRole('group', { name: '카드 2', exact: true });
  const preview = card.getByRole('img');
  await expect(preview).toBeVisible();
  const before = await preview.getAttribute('src');

  await card.getByRole('combobox', { name: '2번 카드 틀 본문' }).click();
  await page.getByRole('option', { name: '행사 정보' }).click();
  await page.getByRole('button', { name: '수정 저장' }).click();
  await expect(page.getByRole('status').filter({ hasText: '수정을 저장했습니다' })).toBeVisible();

  await expect(card.getByRole('combobox', { name: '2번 카드 틀 행사 정보' })).toBeVisible();
  await expect(preview).not.toHaveAttribute('src', before ?? '');
  const res = await page.request.get((await preview.getAttribute('src')) ?? '');
  expect(res.ok()).toBe(true);
  expect(res.headers()['content-type']).toBe('image/jpeg');
});
