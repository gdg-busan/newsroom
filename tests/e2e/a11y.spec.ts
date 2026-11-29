import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { loginAs, SEED, tabTo } from './fixtures';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** 명세 §11.1: 위반 없음, `h1` 하나, `main` 랜드마크, 검색 제외 메타. */
async function expectAccessiblePage(page: Page) {
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.getByRole('main')).toHaveCount(1);
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, nofollow');
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  expect(violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }))).toEqual(
    [],
  );
}

test('로그인 화면', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { level: 1, name: 'GDG 부산 편집실' })).toBeVisible();
  await expectAccessiblePage(page);
});

test.describe('운영진 화면', () => {
  test.beforeEach(async ({ page }) => {
    await loginAs(page, SEED.operator);
    await expect(page).toHaveURL(/\/$/);
  });

  const pages: { name: string; path: string; ready: (page: Page) => Promise<void> }[] = [
    {
      name: '행사 목록',
      path: '/events',
      ready: (p) => expect(p.getByRole('link', { name: 'Builder Day 부산 (예시)' })).toBeVisible(),
    },
    {
      name: '행사 상세',
      // 티켓타코·게시글 표가 있는 「일정·글」 탭을 본다.
      path: `/events/${SEED.eventId}?tab=posts`,
      ready: async (p) => {
        await expect(p.getByLabel('행사 제목')).toHaveValue('Builder Day 부산 (예시)');
        // 서버 경로가 에뮬레이터 ID 토큰을 받아들이고, 키가 없으니 티켓타코 연동은 꺼진다.
        await expect(p.getByText('티켓타코 API 키를 설정하면')).toBeVisible();
        await expect(p.getByRole('rowheader', { name: '광고' })).toBeVisible();
      },
    },
    {
      name: '회의록',
      path: `/meetings/${SEED.meetingId}`,
      ready: (p) => expect(p.getByText('장소 대관을 확인한다.')).toBeVisible(),
    },
    {
      name: '달력',
      path: '/calendar',
      ready: (p) => expect(p.getByRole('link', { name: /모집 오픈/ })).toBeVisible(),
    },
    {
      name: '글 목록',
      path: '/posts',
      ready: (p) => expect(p.getByRole('tab', { name: /^승인 대기 \d+$/ })).toBeVisible(),
    },
    {
      name: '새 글',
      path: '/posts/new',
      ready: (p) => expect(p.getByLabel('사실 메모')).toBeVisible(),
    },
    {
      name: '글 상세',
      path: `/posts/${SEED.draftPostId}`,
      ready: (p) => expect(p.getByRole('heading', { level: 1, name: /전날 안내/ })).toBeVisible(),
    },
    {
      name: '설정',
      path: '/settings',
      ready: (p) => expect(p.getByRole('button', { name: `${SEED.operator} 삭제` })).toBeVisible(),
    },
    {
      name: '설정 연결',
      path: '/settings?section=connections',
      ready: async (p) => {
        // `/api/meta/connection`이 Admin SDK로 에뮬레이터 토큰을 검증해 응답한다.
        await expect(
          p.getByText('아직 연결되지 않았습니다. 개발 담당에게 알려 주세요'),
        ).toHaveCount(2);
      },
    },
  ];

  for (const { name, path, ready } of pages) {
    test(name, async ({ page }) => {
      await page.goto(path);
      await ready(page);
      await expectAccessiblePage(page);
    });
  }

  test('설정: 본인 계정은 지울 수 없고 이유를 알린다', async ({ page }) => {
    await page.goto('/settings');
    const remove = page.getByRole('button', { name: `${SEED.operator} 삭제` });
    await expect(remove).toHaveAttribute('aria-disabled', 'true');
    await expect(remove).toHaveAccessibleDescription('본인 계정은 삭제할 수 없습니다');
    await tabTo(page, remove);
    await page.keyboard.press('Enter');
    await expect(remove).toBeVisible();
  });

  test('설정: 문체 샘플 삭제 확인은 키보드로 열고 Escape로 닫힌다', async ({ page }) => {
    await page.goto('/settings?section=quality');
    const remove = page.getByRole('button', { name: /^Instagram 샘플 삭제/ });
    await tabTo(page, remove);
    await page.keyboard.press('Enter');
    const confirm = page.getByRole('button', { name: '정말 삭제' });
    await expect(confirm).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeHidden();
    await expect(remove).toBeFocused();
  });
});
