import { mkdirSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { GOOGLE_PHOTOS_STUB_PORT } from './env-keys';
import { loginAs, SEED } from './fixtures';

const EVENT_ID = 'e2e-album-event';
const BROKEN_EVENT_ID = 'e2e-album-broken-event';
const STUB = `http://127.0.0.1:${GOOGLE_PHOTOS_STUB_PORT}`;
const OUT = 'test-results/album-photos';

const db = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('에뮬레이터에서만 돕니다');
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-newsroom' });
  return getFirestore(app);
};

test.beforeAll(async () => {
  mkdirSync(OUT, { recursive: true });
  const seed = (await db().doc(`events/${SEED.eventId}`).get()).data();
  // 앨범 링크는 가짜 구글 포토(`google-photos-stub.mjs`)의 짧은 링크다.
  await db()
    .doc(`events/${EVENT_ID}`)
    .set({
      ...seed,
      title: '앨범 시험 행사 (예시)',
      review: { albumUrl: `${STUB}/fake-album`, sheetUrl: '' },
    });
  await db()
    .doc(`events/${BROKEN_EVENT_ID}`)
    .set({
      ...seed,
      title: '깨진 앨범 시험 행사 (예시)',
      review: { albumUrl: `${STUB}/broken-album`, sheetUrl: '' },
    });
});

test.afterAll(async () => {
  for (const id of [EVENT_ID, BROKEN_EVENT_ID]) {
    for (const d of (await db().collection(`events/${id}/photos`).get()).docs) {
      await db().doc(`${d.ref.path}/blob/full`).delete();
      await d.ref.delete();
    }
    await db().doc(`events/${id}`).delete();
  }
});

const axe = async (page: import('@playwright/test').Page) =>
  (
    await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze()
  ).violations.map(({ id, nodes }) => ({ id, targets: nodes.map((n) => n.target) }));

test('앨범에서 두 장을 골라 가져오면 사진은 올라가고 동영상은 건너뛴다', async ({ page }) => {
  await loginAs(page, SEED.operator);
  // 불러오는 중 상태를 캡처하도록 목록 응답을 잠시 붙잡는다.
  let release = () => {};
  const held = new Promise<void>((r) => {
    release = r;
  });
  await page.route(`**/api/events/${EVENT_ID}/album-photos`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`/events/${EVENT_ID}?tab=review`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('앨범 시험 행사 (예시)');
  await expect(page.getByText('고른 사진 0장 / 올린 사진 0장')).toBeVisible();

  await page.getByRole('button', { name: '앨범에서 고르기' }).click();
  const dialog = page.getByRole('dialog', { name: '앨범에서 고르기' });
  await expect(dialog.getByText('앨범을 불러오는 중입니다')).toBeVisible();
  await dialog.screenshot({ path: `${OUT}/loading.png` });
  release();

  await expect(dialog.getByRole('button', { name: /^사진 \d$/ })).toHaveCount(3);
  await expect
    .poll(() =>
      dialog
        .getByRole('img')
        .evaluateAll((imgs) => imgs.every((img) => (img as HTMLImageElement).naturalWidth === 300)),
    )
    .toBe(true);
  await page.getByRole('button', { name: '사진 1', exact: true }).click();
  // 키보드로도 고른다. 사진 2는 가짜 서버가 동영상을 돌려준다.
  await page.getByRole('button', { name: '사진 2', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: '사진 2', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await dialog.screenshot({ path: `${OUT}/picked.png` });
  expect(await axe(page)).toEqual([]);

  await dialog.getByRole('button', { name: '가져오기' }).click();
  await expect(dialog).toBeHidden({ timeout: 30_000 });
  await expect(page.getByRole('status').filter({ hasText: '사진 1장을 올렸습니다.' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('1장은 사진이 아니어서 건너뛰었습니다.')).toBeVisible();
  await expect(page.getByText('고른 사진 0장 / 올린 사진 1장')).toBeVisible();
  await page
    .getByRole('heading', { name: '후기 사진' })
    .locator('xpath=../..')
    .screenshot({ path: `${OUT}/imported.png` });

  // 「사진 올리기」와 같은 형식(1080×1350 JPEG, 800KB 이하)으로 저장된다.
  const photos = (await db().collection(`events/${EVENT_ID}/photos`).get()).docs;
  expect(photos).toHaveLength(1);
  const data = (await db().doc(`${photos[0].ref.path}/blob/full`).get()).data()?.data as Buffer;
  expect(data.length).toBeLessThanOrEqual(800_000);
  expect(await sharp(data).metadata()).toMatchObject({ width: 1080, height: 1350 });
});

test('앨범을 읽지 못하면 이유와 「사진 올리기」를 안내한다', async ({ page }) => {
  await loginAs(page, SEED.operator);
  await page.goto(`/events/${BROKEN_EVENT_ID}?tab=review`);
  await expect(page.getByText('고른 사진 0장 / 올린 사진 0장')).toBeVisible();
  await page.getByRole('button', { name: '앨범에서 고르기' }).click();
  const dialog = page.getByRole('dialog', { name: '앨범에서 고르기' });
  await expect(
    dialog.getByText(
      '앨범을 읽지 못했습니다. 앨범이 링크 공유로 열려 있는지 확인하고, 안 되면 「사진 올리기」를 써 주세요.',
    ),
  ).toBeVisible();
  await expect(dialog.getByRole('button', { name: '가져오기' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  await dialog.screenshot({ path: `${OUT}/error.png` });
  expect(await axe(page)).toEqual([]);
});
