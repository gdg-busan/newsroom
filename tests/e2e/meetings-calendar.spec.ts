import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { loginAs, SEED } from './fixtures';

const SCREENS = '.superpowers/sdd/2026-11-28-editorial-redesign/task-27-screens';

/** 1280·390 폭에서 화면이 가로로 넘치지 않는지 확인하고 캡처한다. */
async function capture(page: Page, name: string) {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    // 크기가 바뀐 뒤 배치가 끝나기를 두 프레임 기다린다. 기다리지 않으면 전체 캡처에 머리글이 겹쳐 찍힌다.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
    await page.screenshot({ path: `${SCREENS}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual(
    [],
  );
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
});

test('메뉴의 「회의」에서 회의 목록으로 간다', async ({ page }) => {
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '회의' })
    .click();
  await expect(page).toHaveURL(/\/meetings$/);
  await expect(page.getByRole('heading', { level: 1, name: '회의' })).toBeVisible();
  const table = page.getByRole('table', { name: '회의 목록' });
  const row = table.getByRole('row', { name: /Builder Day 준비 회의/ });
  await expect(row).toBeVisible();
  await expect(row.getByRole('cell').nth(2)).toHaveText('Builder Day 부산 (예시)');
  await expect(row.getByRole('cell').nth(3)).toHaveText('1');
  await capture(page, 'meetings-list');
  await expectNoViolations(page);
  await row.getByRole('link', { name: 'Builder Day 준비 회의 (예시)' }).click();
  await expect(page).toHaveURL(new RegExp(`/meetings/${SEED.meetingId}$`));
});

test('달력에 행사 띠와 회의가 보이고 범례 색이 같다', async ({ page }) => {
  await page.goto('/calendar');
  await expect(page.getByRole('heading', { level: 1, name: '달력' })).toBeVisible();
  const legend = page.getByRole('list', { name: '범례' });
  await expect(legend.getByText('회의')).toBeVisible();
  const meeting = page.getByRole('link', { name: /Builder Day 준비 회의/ });
  await expect(meeting).toBeVisible();
  const dot = await meeting
    .locator('span')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  const legendDot = await legend
    .getByText('회의')
    .locator('span')
    .first()
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(dot).toBe(legendDot);
  await capture(page, 'calendar-meeting');

  // 시드 행사는 2026-12에 있다(다른 흐름이 날짜를 바꿔도 같은 달이다).
  await page.getByRole('button', { name: '다음 달' }).click();
  const band = page.getByRole('link', { name: '행사 Builder Day 부산 (예시)' });
  await expect(band).toBeVisible();
  const swatch = legend.getByText('Builder Day 부산 (예시)').locator('span').first();
  expect(await band.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    await swatch.evaluate((el) => getComputedStyle(el).backgroundColor),
  );
  await capture(page, 'calendar-event');
  // 좁은 화면은 표 대신 일정이 있는 날만 목록으로 보인다.
  await page.setViewportSize({ width: 390, height: 900 });
  await expect(page.getByRole('table')).toHaveCount(0);
  await expect(page.getByRole('list', { name: '12월 일정' })).toBeVisible();
  await expect(band).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await expectNoViolations(page);
  await band.click();
  await expect(page).toHaveURL(new RegExp(`/events/${SEED.eventId}$`));
});

test('글 상세의 AI 패널 이름과 막힌 버튼 모양', async ({ page }) => {
  await page.goto(`/posts/${SEED.draftPostId}`);
  await expect(page.getByRole('heading', { level: 2, name: 'AI로 다시 쓰기' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI로 다시 쓰기' })).toBeVisible();
  await capture(page, 'post-detail');

  // aria-disabled 단추는 disabled와 같은 배경(`line`, #D8D3C8)으로 보인다.
  await page.goto('/settings');
  const remove = page.getByRole('button', { name: `${SEED.operator} 삭제` });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  expect(await remove.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    'rgb(216, 211, 200)',
  );
});
