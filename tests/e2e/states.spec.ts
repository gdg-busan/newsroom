import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual(
    [],
  );
}

/** 확인용 캡처. `SCREENSHOT_DIR`을 주면 그 폴더에 저장한다. */
async function capture(page: Page, name: string) {
  const dir = process.env.SCREENSHOT_DIR;
  if (dir) await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

test.describe('화면 상태 규칙', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, SEED.operator);
    await expect(page).toHaveURL(/\/events$/);
  });

  test('「오늘」(/)은 404가 아니고 네 카드를 그린다', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: '오늘' })).toBeVisible();
    for (const name of ['승인 대기 글', '이번 주 예약·게시', '다가오는 행사와 회의', '경고']) {
      await expect(page.getByRole('region', { name })).toBeVisible();
    }
    await expect(page.getByRole('link', { name: '오늘' })).toHaveAttribute('aria-current', 'page');
    // 시드 글(초안)이 승인 대기에 보이고, 불러오는 중 표시는 사라진다.
    await expect(
      page.getByRole('region', { name: '승인 대기 글' }).getByRole('link').first(),
    ).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: '불러오는 중입니다' })).toHaveCount(0);
    await capture(page, 'today');
    await expectNoViolations(page);
  });

  test('없는 주소는 화면 틀 안의 404이고 「오늘로 가기」로 돌아간다', async ({ page }) => {
    // 화면 틀이 먼저 흘러 나가므로 상태 코드는 200이다. 검색에는 제외 메타(noindex)가 막는다.
    await page.goto('/없는/주소');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(page.getByRole('navigation', { name: '주요 메뉴' })).toBeVisible();
    await expect(
      page.getByRole('main').getByRole('heading', { level: 1, name: '찾을 수 없는 화면입니다' }),
    ).toBeVisible();
    await capture(page, 'not-found');
    await expectNoViolations(page);
    await page.getByRole('link', { name: '오늘로 가기' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { level: 1, name: '오늘' })).toBeVisible();
  });

  test('로그인 확인이 느려도 화면 틀과 스켈레톤을 먼저 그린다', async ({ page }) => {
    // 운영진 허용 목록 조회(Firestore 에뮬레이터)를 늦춘다.
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/127\.0\.0\.1:8080|localhost:8080/, async (route) => {
      await gate;
      await route.continue();
    });
    await page.goto('/events', { waitUntil: 'commit' });
    const main = page.getByRole('main');
    await expect(page.getByRole('banner')).toBeVisible();
    await expect(main).toBeVisible();
    await expect(main.getByRole('status')).toContainText('확인하는 중입니다');
    // 0.3초 뒤에 막대가 나타난다. 글자만 찍는 단락은 없다.
    await expect(main.locator('[aria-hidden="true"] > div').first()).toBeVisible();
    await expect(page.locator('p', { hasText: /^확인하는 중입니다$/ })).toHaveCount(0);
    await capture(page, 'auth-checking');
    await expectNoViolations(page);
    release();
    await expect(page.getByRole('heading', { level: 1, name: '행사' })).toBeVisible();
  });
});
