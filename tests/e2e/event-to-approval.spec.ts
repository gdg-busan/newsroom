import { expect, test } from '@playwright/test';
import { loginAs, SEED, tabTo } from './fixtures';

// 시드 데이터를 바꾸는 흐름이라 다시 시도하면 바뀐 데이터에서 돌게 된다. 다시 시도하지 않는다.
test.describe.configure({ retries: 0 });

// 시드의 승인 글을 아래 흐름이 게시 완료로 바꾸므로 그보다 먼저 돈다.
test('390px 이미 승인한 글의 아래 바는 「승인하기」 대신 「승인 탭 열기」를 보인다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/posts/${SEED.approvedPostId}`);
  const open = page.getByRole('button', { name: '승인 탭 열기' });
  await expect(open).toBeVisible();
  await expect(page.getByRole('button', { name: '승인하기' })).toHaveCount(0);
  await open.click();
  await expect(page.getByRole('tab', { name: '승인' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('button', { name: '승인 취소' })).toBeInViewport();
});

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

  // 날짜 입력은 연·월·일 칸으로 나뉜다. Tab으로 들어오면 연 칸에 있고, 연 칸은 네 자리를 넘게 받으므로 →로 넘긴다.
  await tabTo(page, date);
  await page.keyboard.type('2026');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('1212');
  await expect(date).toHaveValue('2026-12-12');
  // 시드의 날짜는 이미 확정이다.
  await expect(page.getByRole('button', { name: '날짜 확정 취소' })).toBeVisible();
  // 저장 바는 화면 맨 끝에 있다. 숨은 탭은 Tab 순서에 들지 않아 개요 탭 다음에 닿는다.
  await tabTo(page, page.getByRole('button', { name: '저장', exact: true }));
  await page.keyboard.press('Space');
  await expect(page.getByRole('status').filter({ hasText: '게시글' })).toHaveText(
    '게시글 1건이 재확인 필요로 바뀌었습니다',
  );

  await tabTo(page, page.getByRole('link', { name: '달력' }));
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

test('390px 「편집」 탭에서 아래 「승인하기」를 누르면 「승인」 탭의 예약 일시로 간다', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/posts/${SEED.draftPostId}`);
  await expect(page.getByRole('tab', { name: '편집' })).toHaveAttribute('aria-selected', 'true');
  const goApprove = page.getByRole('button', { name: '승인하기' });
  await expect(goApprove).toBeVisible();
  await goApprove.click();
  await expect(page.getByRole('tab', { name: '승인' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('예약 일시')).toBeFocused();
  await expect(goApprove).toBeHidden();
  // 「승인」 탭에서는 승인·반려가 아래에 고정된다.
  await expect(page.getByRole('button', { name: '반려' })).toBeInViewport();
  // 운영진 메모 제목을 누르면 입력으로 간다.
  await page.getByText('운영진 메모 (선택)').click();
  await expect(page.getByRole('textbox', { name: '운영진 메모 (선택)' })).toBeFocused();
});
