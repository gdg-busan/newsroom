import { expect, test } from '@playwright/test';
import { loginAs, SEED, tabTo } from './fixtures';

// 시드 데이터를 바꾸는 흐름이라 다시 시도하면 바뀐 데이터에서 돌게 된다. 다시 시도하지 않는다.
test.describe.configure({ retries: 0 });

// 로그인 뒤에는 키보드(Tab·Enter·Space)로만 조작한다.
test('행사 날짜를 바꾸면 승인 글이 재확인 필요가 되고, 다시 승인해 게시 완료로 기록한다', async ({
  page,
}) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await page.goto('/events');

  await tabTo(page, page.getByRole('link', { name: 'Builder Day 부산 (예시)' }));
  await page.keyboard.press('Enter');
  const date = page.getByLabel('날짜', { exact: true });
  await expect(date).toHaveValue('2026-12-05');

  await tabTo(page, date);
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('2026-12-12');
  const confirmed = page.getByRole('checkbox', { name: '날짜 공개 확정' });
  await tabTo(page, confirmed);
  await expect(confirmed).toBeChecked();
  await tabTo(page, page.getByRole('button', { name: '저장', exact: true }));
  await page.keyboard.press('Space');
  await expect(page.getByRole('status').filter({ hasText: '게시글' })).toHaveText(
    '게시글 1건이 재확인 필요로 바뀌었습니다',
  );

  await tabTo(page, page.getByRole('link', { name: '발행 달력' }));
  await page.keyboard.press('Enter');
  const entry = page.getByRole('link', { name: 'Builder Day 부산 (예시) 모집 오픈 재확인 필요' });
  await tabTo(page, entry);
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Builder Day 부산 (예시) 모집 오픈',
  );
  // 예약 일시는 이전 승인 값이 채워져 있다.
  await expect(page.getByLabel('예약 일시')).not.toHaveValue('');
  await tabTo(page, page.getByRole('button', { name: '승인', exact: true }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: '승인 취소' })).toBeVisible();

  const instagram = page.getByLabel('인스타그램 게시물 주소');
  await tabTo(page, instagram);
  await page.keyboard.type('https://www.instagram.com/p/e2eExample/');
  await tabTo(page, page.getByRole('button', { name: '게시 완료로 기록' }));
  await page.keyboard.press('Enter');

  await expect(page.getByText('게시 완료', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: '인스타그램 게시물' })).toHaveAttribute(
    'href',
    'https://www.instagram.com/p/e2eExample/',
  );
});
