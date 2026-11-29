import { expect, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

// 시드 데이터를 지우는 흐름이라 다시 시도하지 않는다.
test.describe.configure({ retries: 0 });

test('행사를 삭제하면 미게시 글은 지워지고 게시 글은 「삭제된 행사」로 남으며 회의는 일반 회의가 된다', async ({
  page,
}) => {
  await loginAs(page, SEED.operator);
  await page.goto(`/events/${SEED.deleteEventId}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('삭제 시험 행사 (예시)');

  await page.getByRole('tab', { name: '운영' }).click();
  const del = page
    .getByRole('region', { name: '위험 구역' })
    .getByRole('button', { name: '행사 삭제', exact: true });
  await del.click();
  const confirm = page.getByRole('button', { name: '정말 삭제' });
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(del).toBeFocused();

  await del.click();
  await page.getByRole('button', { name: '정말 삭제' }).click();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.getByRole('link', { name: '삭제 시험 행사 (예시)' })).toHaveCount(0);

  // 게시 글은 남아 「삭제된 행사」로 보이고, 미게시 글은 사라진다.
  await page.goto(`/posts/${SEED.deletePostedPostId}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    '삭제된 행사 · 삭제 시험 행사 (예시) 회고',
  );
  await page.goto(`/posts/${SEED.deleteDraftPostId}`);
  await expect(page.getByText('글을 찾을 수 없습니다.')).toBeVisible();

  // 회의는 남고 행사 연결만 끊긴다.
  await page.goto(`/meetings/${SEED.deleteMeetingId}`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('삭제 시험 회의 (예시)');
});
