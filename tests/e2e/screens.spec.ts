import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { type DocumentData, getFirestore } from 'firebase-admin/firestore';
import { GOOGLE_PHOTOS_STUB_PORT } from './env-keys';
import { loginAs, SEED } from './fixtures';

/** CI가 아티팩트로 올리는 전 화면 캡처 폴더. */
const SCREENS = 'test-results/screens';
const WIDTHS = [1280, 390] as const;

const SCREEN_LIST: { name: string; path: string; h1?: string | RegExp }[] = [
  { name: 'today', path: '/', h1: '오늘' },
  { name: 'posts', path: '/posts', h1: '글' },
  { name: 'post-new', path: '/posts/new', h1: '새 글' },
  { name: 'post-detail', path: `/posts/${SEED.draftPostId}` },
  { name: 'events', path: '/events', h1: '행사' },
  { name: 'event-detail', path: `/events/${SEED.eventId}` },
  // 숨은 탭은 첫 캡처·axe 검사에 들지 않으므로 탭마다 연다.
  ...(['posts', 'meetings', 'ops', 'review'] as const).map((tab) => ({
    name: `event-detail-${tab}`,
    path: `/events/${SEED.eventId}?tab=${tab}`,
  })),
  { name: 'meetings', path: '/meetings', h1: '회의' },
  { name: 'meeting', path: `/meetings/${SEED.meetingId}` },
  { name: 'meeting-new', path: '/meetings/new?date=2026-12-03', h1: '새 회의' },
  { name: 'calendar', path: '/calendar', h1: '달력' },
  { name: 'surveys', path: '/surveys', h1: '만족도' },
  // 설정은 하위 화면마다 연다.
  ...(['team', 'quality', 'automation', 'connections'] as const).map((section) => ({
    name: `settings-${section}`,
    path: `/settings?section=${section}`,
    h1: '설정',
  })),
  { name: 'not-found', path: '/없는/주소', h1: '찾을 수 없는 화면입니다' },
];

/** 불러오는 중 표시(스켈레톤의 읽기 글자 포함)가 모두 사라지고 두 프레임이 지나기를 기다린다. */
async function settle(page: Page) {
  await expect(page.getByText(/불러오는 중입니다|확인하는 중입니다/)).toHaveCount(0, {
    timeout: 15_000,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    // 카드 미리보기 같은 이미지가 다 받아질 때까지 기다린다.
    await Promise.all(
      Array.from(document.images, (img) =>
        img.complete
          ? null
          : new Promise((done) => {
              img.addEventListener('load', done);
              img.addEventListener('error', done);
            }),
      ),
    );
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
  });
}

async function check(page: Page, name: string, h1?: string | RegExp) {
  if (h1) await expect(page.getByRole('heading', { level: 1, name: h1 })).toBeVisible();
  await expect(page.locator('h1')).toHaveCount(1);
  await settle(page);
  await expect(page.getByRole('main')).toHaveCount(1);
  // 404는 Next가 `noindex` 메타를 하나 더 넣는다. 모두 검색 제외인지 본다.
  const robots = await page
    .locator('meta[name="robots"]')
    .evaluateAll((els) => els.map((el) => el.getAttribute('content') ?? ''));
  expect(robots.length).toBeGreaterThan(0);
  for (const content of robots) expect(content).toContain('noindex');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await settle(page);
    // 한 화면의 문제로 나머지 폭·검사를 건너뛰지 않게 soft로 모은다.
    expect
      .soft(
        await page.evaluate(() => document.documentElement.scrollWidth),
        `${name} ${width}px 가로 넘침`,
      )
      .toBeLessThanOrEqual(width);
    await page.screenshot({ path: `${SCREENS}/${name}-${width}.png`, fullPage: true });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect
      .soft(
        violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })),
        `${name} ${width}px axe`,
      )
      .toEqual([]);
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

const db = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('에뮬레이터에서만 돕니다');
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-newsroom' });
  return getFirestore(app);
};

test.beforeAll(() => {
  mkdirSync(SCREENS, { recursive: true });
});

test.beforeEach(async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
});

test.describe('일반 데이터', () => {
  for (const { name, path, h1 } of SCREEN_LIST) {
    test(name, async ({ page }) => {
      await page.goto(path);
      await check(page, name, h1);
    });
  }
});

test('calendar-new-meeting', async ({ page }) => {
  await page.goto('/calendar');
  await page.getByRole('button', { name: '새 회의' }).click();
  await expect(page.getByRole('dialog', { name: '새 회의' })).toBeVisible();
  // 대화상자가 열리면 본문(`main`)이 가려지므로 `check` 대신 캡처와 axe만 본다.
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await settle(page);
    await page.screenshot({ path: `${SCREENS}/calendar-new-meeting-${width}.png` });
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    expect
      .soft(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })))
      .toEqual([]);
  }
});

test('album-picker', async ({ page }) => {
  // 앨범 링크가 가짜 구글 포토를 가리키는 전용 행사. 시드 행사의 캡처를 바꾸지 않는다.
  const id = 'e2e-album-screens';
  const seed = (await db().doc(`events/${SEED.eventId}`).get()).data();
  await db()
    .doc(`events/${id}`)
    .set({
      ...seed,
      review: { albumUrl: `http://127.0.0.1:${GOOGLE_PHOTOS_STUB_PORT}/fake-album`, sheetUrl: '' },
    });
  try {
    await page.goto(`/events/${id}?tab=review`);
    await page.getByRole('button', { name: '앨범에서 고르기' }).click();
    const dialog = page.getByRole('dialog', { name: '앨범에서 고르기' });
    await expect(dialog.getByRole('button', { name: /^사진 \d$/ })).toHaveCount(3);
    await dialog.getByRole('button', { name: '사진 1', exact: true }).click();
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await settle(page);
      await page.screenshot({ path: `${SCREENS}/album-picker-${width}.png` });
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect
        .soft(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })))
        .toEqual([]);
    }
    // 크게 보기(명세 §9). 가짜 서버의 사진 1은 1080×1350 JPEG다.
    await dialog.getByRole('button', { name: '사진 1 크게 보기' }).click();
    const viewer = page.getByRole('dialog', { name: '사진 1' });
    await expect(viewer.getByRole('button', { name: '고르기 풀기' })).toBeVisible();
    // 열리는 애니메이션 중에 찍으면 아래 대화상자가 비쳐 보인다.
    await expect(viewer).toHaveCSS('opacity', '1');
    for (const width of WIDTHS) {
      await page.setViewportSize({ width, height: 900 });
      await settle(page);
      await page.screenshot({ path: `${SCREENS}/album-viewer-${width}.png` });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
        width,
      );
      const { violations } = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();
      expect
        .soft(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) })))
        .toEqual([]);
    }
  } finally {
    await db().doc(`events/${id}`).delete();
  }
});

test.describe('빈 데이터', () => {
  // 빈 데이터를 만들었다가 되돌리므로 다시 시도하지 않는다. 실패로 작업자가 바뀌면 afterAll이 먼저 되돌리고 beforeAll이 다시 비운다.
  test.describe.configure({ retries: 0 });
  // 운영진 허용 목록(`config/settings`)만 남기고 지운다. 지운 문서는 끝나면 되돌린다.
  const saved = new Map<string, DocumentData>();
  test.beforeAll(async () => {
    for (const name of ['events', 'posts', 'meetings', 'tasks', 'styleSamples', 'surveys']) {
      for (const d of (await db().collection(name).get()).docs) {
        saved.set(d.ref.path, d.data());
        await d.ref.delete();
      }
    }
  });
  test.afterAll(async () => {
    for (const [path, data] of saved) await db().doc(path).set(data);
  });

  // 행사 상세 탭 캡처는 빈 데이터에서 모두 같은 「찾을 수 없습니다」라 하나만 본다.
  for (const { name, path, h1 } of SCREEN_LIST.filter((s) => !s.name.startsWith('event-detail-'))) {
    // 상세 화면은 문서가 없는 상태(「찾을 수 없습니다」)를 본다.
    const emptyH1 = h1 && !path.includes(SEED.draftPostId) ? h1 : undefined;
    test(`${name} (빈 데이터)`, async ({ page }) => {
      await page.goto(path);
      await check(page, `${name}-empty`, emptyH1);
    });
  }
});
