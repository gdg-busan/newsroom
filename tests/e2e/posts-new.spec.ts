import { expect, type Page, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { type DocumentData, getFirestore } from 'firebase-admin/firestore';
import { DISPATCH_STUB_PORT } from './env-keys';
import { loginAs, SEED } from './fixtures';

// 행사·글을 비운 상태를 만들었다가 되돌리므로 다시 시도하지 않는다.
test.describe.configure({ mode: 'serial', retries: 0 });

const SCREENS = '.superpowers/sdd/2026-11-28-editorial-redesign/task-25-screens';

/** 확인용 캡처. 넓은 화면(1280)과 휴대폰 폭(390)을 함께 남긴다. */
async function capture(page: Page, name: string) {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${SCREENS}/${name}-${width}.png`, fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 720 });
}

// `pnpm test:e2e`의 `firebase emulators:exec`가 FIRESTORE_EMULATOR_HOST를 넣어 준다. 에뮬레이터에만 쓴다.
const db = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('에뮬레이터에서만 돕니다');
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-newsroom' });
  return getFirestore(app);
};
const saved = new Map<string, DocumentData>();

test.beforeAll(async () => {
  for (const name of ['events', 'posts']) {
    for (const d of (await db().collection(name).get()).docs) {
      saved.set(d.ref.path, d.data());
      await d.ref.delete();
    }
  }
});

test.afterAll(async () => {
  for (const d of (await db().collection('posts').get()).docs) await d.ref.delete();
  for (const [path, data] of saved) await db().doc(path).set(data);
});

test.beforeEach(async ({ page }) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
});

test('행사도 글도 없으면 「글」은 탭마다 빈 상태와 「새 글」을 보인다', async ({ page }) => {
  await page
    .getByRole('navigation', { name: '주요 메뉴' })
    .getByRole('link', { name: '글' })
    .click();
  await expect(page.getByRole('heading', { level: 1, name: '글' })).toBeVisible();
  await expect(page.getByRole('tab', { name: '승인 대기 0' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByText('승인을 기다리는 글이 없습니다.')).toBeVisible();
  await capture(page, 'posts-empty');
  await page.getByRole('tab', { name: '반려 0' }).click();
  await expect(page.getByText('반려한 글이 없습니다.')).toBeVisible();
  await expect(page).toHaveURL(/\?tab=rejected$/);
  await page.getByRole('tabpanel').getByRole('link', { name: '새 글' }).click();
  await expect(page.getByRole('heading', { level: 1, name: '새 글' })).toBeVisible();
});

test('행사 0개에서 「새 글 → 공지」로 요청하면 글 상세로 가 「생성 중」을 보이고, 목록에 잡힌다', async ({
  page,
  request,
}) => {
  await page.goto('/posts/new');
  await page.getByRole('radio', { name: /행사 글/ }).check();
  await expect(page.getByText('아직 행사가 없습니다.')).toBeVisible();
  await page.getByRole('radio', { name: /공지/ }).check();
  const memo = '12월 정기 모임은 부산 예시홀 3층에서 합니다.';
  await page.getByLabel('사실 메모').fill(memo);
  await page.getByLabel('추가 지시 (선택)').fill('짧게');
  await page.getByLabel('희망 게시 시각 (선택)').fill('2026-12-04T19:30');
  await capture(page, 'post-new-notice');
  await page.getByRole('button', { name: 'AI로 쓰기' }).click();

  await expect(page).toHaveURL(/\/posts\/(?!new$)[A-Za-z0-9]+$/);
  const postId = page.url().split('/').pop() as string;
  // 제목이 생기기 전에는 메모 앞부분을 임시 제목으로 쓴다.
  await expect(page.getByRole('heading', { level: 1, name: memo })).toBeVisible();
  await expect(page.getByText('생성 중', { exact: true })).toBeVisible();
  await capture(page, 'post-detail-generating');

  const calls = await (await request.get(`http://127.0.0.1:${DISPATCH_STUB_PORT}/calls`)).json();
  expect(calls.filter((id: string) => id === postId)).toHaveLength(1);
  expect((await db().doc(`posts/${postId}`).get()).data()).toMatchObject({
    kind: 'notice',
    eventId: null,
    status: 'generating',
    desiredAt: '2026-12-04T19:30:00+09:00',
  });

  await page.goto('/posts?tab=generating');
  await expect(page.getByRole('tab', { name: '생성 중 1' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  const row = page.getByRole('tabpanel').getByRole('listitem');
  await expect(row.getByRole('link', { name: memo })).toHaveAttribute('href', `/posts/${postId}`);
  await capture(page, 'posts-filled');
});

test('「새 글 → 기술 소식」은 주제 칸을 보이고, 적은 주제를 요청에 담아 글에 저장한다', async ({
  page,
}) => {
  await page.goto('/posts/new');
  await expect(page.getByLabel('주제 (선택)')).toHaveCount(0);
  await page.getByRole('radio', { name: /기술 소식/ }).check();
  await expect(
    page.getByText('주제를 적으면 그 주제로 검색해 씁니다. 비워 두면 허용한 공식 블로그에서', {
      exact: false,
    }),
  ).toBeVisible();
  const topic = page.getByLabel('주제 (선택)');
  await expect(topic).toHaveAttribute('placeholder', '예: 피클앱 내 미니앱 만들기');
  await topic.fill('피클앱 내 미니앱 만들기');
  await capture(page, 'post-new-news-topic');

  const sent = page.waitForRequest(
    (r) => r.url().endsWith('/api/posts/generate') && r.method() === 'POST',
  );
  await page.getByRole('button', { name: 'AI로 쓰기' }).click();
  expect((await sent).postDataJSON()).toEqual({ kind: 'news', topic: '피클앱 내 미니앱 만들기' });
  await expect(page).toHaveURL(/\/posts\/(?!new$)[A-Za-z0-9]+$/);
  const postId = page.url().split('/').pop() as string;
  expect((await db().doc(`posts/${postId}`).get()).data()).toMatchObject({
    kind: 'news',
    status: 'generating',
    topic: '피클앱 내 미니앱 만들기',
  });
});
