import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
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

  // 시드 행사는 2026-12에 있다(다른 흐름이 날짜를 바꿔도 같은 달이다). 달력은 이번 달(서울)에서 열리므로
  // 오늘과의 달 차이만큼 넘긴다. 「다음 달」 한 번으로 두면 2026-12부터 실패한다(2026-12-02 CI).
  const [y, m] = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' })
    .format(new Date())
    .split('-')
    .map(Number);
  const diff = (2026 - y) * 12 + (12 - m);
  for (let i = 0; i < Math.abs(diff); i++)
    await page.getByRole('button', { name: diff > 0 ? '다음 달' : '이전 달' }).click();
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

test('달력에서 날짜를 골라 바로 회의를 만들고, 만든 회의가 그 날짜에 보인다', async ({ page }) => {
  await page.goto('/calendar');
  // 보이는 달의 15일에 만든다. 다시 시도해도 겹치지 않게 제목에 시각을 붙인다.
  const label = await page.getByText(/^\d{4}\.\d{2}$/).textContent();
  const [year, month] = String(label).split('.').map(Number);
  const date = `${year}-${String(month).padStart(2, '0')}-15`;
  const title = `달력 회의 ${Date.now()}`;
  await page.getByRole('button', { name: `${month}월 15일 회의 만들기` }).click();
  const dialog = page.getByRole('dialog', { name: '새 회의' });
  await expect(dialog.getByLabel('날짜')).toHaveValue(date);
  await dialog.getByLabel('제목').fill(title);
  await dialog.getByLabel('시각').fill('19:00');
  // 에뮬레이터에는 Google 연결이 없어 초대 선택이 막혀 있다.
  await expect(
    dialog.getByRole('checkbox', { name: 'Google Calendar로 초대 보내기' }),
  ).toBeDisabled();
  await dialog.getByRole('button', { name: '회의 만들기' }).click();
  await expect(dialog).toBeHidden();
  const notice = page.getByRole('status').filter({ hasText: '회의를 만들었습니다.' });
  await expect(notice).toBeVisible();
  await expect(notice).not.toContainText('캘린더 초대');
  const cell = page.getByRole('cell').filter({ has: page.locator(`time[datetime="${date}"]`) });
  await expect(cell.getByRole('link', { name: new RegExp(`19:00 ${title}`) })).toBeVisible();
  await expectNoViolations(page);
  await notice.getByRole('link', { name: '회의 열기' }).click();
  await expect(page).toHaveURL(/\/meetings\/[^/]+$/);
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  await expect(page.getByRole('button', { name: '캘린더 초대 보내기' })).toBeVisible();
});

test('글 상세의 AI 패널 이름과 막힌 버튼 모양', async ({ page }) => {
  await page.goto(`/posts/${SEED.draftPostId}`);
  await expect(page.getByRole('heading', { level: 2, name: 'AI로 다시 쓰기' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'AI로 다시 쓰기' })).toBeVisible();
  await capture(page, 'post-detail');

  // aria-disabled 단추는 disabled와 같은 배경(`line`, #E4E4E7)으로 보인다.
  await page.goto('/settings');
  const remove = page.getByRole('button', { name: `${SEED.operator} 삭제` });
  await expect(remove).toHaveAttribute('aria-disabled', 'true');
  expect(await remove.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(
    'rgb(228, 228, 231)',
  );
});

test('초대 없는 회의를 「회의 삭제」로 지우면 목록으로 가고 목록에서 사라진다', async ({
  page,
}) => {
  const title = `지울 회의 ${Date.now()}`;
  await page.goto('/meetings/new?date=2026-12-03');
  await page.getByLabel('제목').fill(title);
  await page.getByLabel('시각').fill('19:00');
  await page.getByRole('button', { name: '회의 만들기' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  // 캘린더 일정이 없으므로 취소 메일 안내가 없다.
  await expect(page.getByText('참석자에게 취소 메일이 갑니다.')).toHaveCount(0);
  await page.getByRole('button', { name: '회의 삭제' }).click();
  await page.getByRole('button', { name: '정말 삭제' }).click();
  await expect(page).toHaveURL(/\/meetings$/);
  await expect(page.getByRole('table', { name: '회의 목록' })).toBeVisible();
  await expect(page.getByRole('link', { name: title })).toHaveCount(0);
});

test.describe('이름이 긴 행사가 있을 때 회의 만들기', () => {
  const LONG_ID = 'e2e-long-title-event';
  // 가상 행사 이름. 공백 없는 긴 글자까지 섞어 선택칸의 최소 너비를 키운다.
  const LONG_TITLE = `Builder Day 부산 예시 행사 ${'가나다라마바사아자차'.repeat(4)} 끝`;
  const db = () => {
    if (!getApps().length) initializeApp({ projectId: 'demo-newsroom' });
    return getFirestore();
  };
  test.beforeAll(async () => {
    process.env.FIRESTORE_EMULATOR_HOST ??= '127.0.0.1:8080';
    const seed = await db().doc(`events/${SEED.eventId}`).get();
    await db()
      .doc(`events/${LONG_ID}`)
      .set({ ...seed.data(), title: LONG_TITLE });
  });
  test.afterAll(async () => {
    await db().doc(`events/${LONG_ID}`).delete();
  });

  /** 대화상자 안에서 가로로 잘리거나 넘치는 곳이 없는지 확인한다. */
  async function expectFits(page: Page, root: ReturnType<Page['locator']>, name: string) {
    for (const width of [1280, 390]) {
      await page.setViewportSize({ width, height: 900 });
      const box = await root.boundingBox();
      expect(await root.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      for (const label of ['행사', '제목', '길이']) {
        const field = await root.getByLabel(label).first().boundingBox();
        expect(field && box && field.x + field.width <= box.x + box.width).toBe(true);
      }
      await page.screenshot({ path: `test-results/meeting-long-title/${name}-${width}.png` });
    }
  }

  test('달력의 「새 회의」 대화상자에서 행사·제목 칸이 잘리지 않는다', async ({ page }) => {
    await page.goto('/calendar');
    await page.getByRole('button', { name: '새 회의' }).click();
    const dialog = page.getByRole('dialog', { name: '새 회의' });
    await expect(dialog.getByRole('option', { name: LONG_TITLE })).toBeAttached();
    await expectFits(page, dialog, 'dialog');
  });

  test('/meetings/new 화면에서도 칸이 잘리지 않는다', async ({ page }) => {
    await page.goto('/meetings/new');
    await expect(page.getByRole('option', { name: LONG_TITLE })).toBeAttached();
    await expectFits(page, page.getByRole('main'), 'page');
  });
});
