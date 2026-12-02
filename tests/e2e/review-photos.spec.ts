import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { loginAs, SEED } from './fixtures';

const EVENT_ID = 'e2e-photo-event';
const POST_ID = `${EVENT_ID}__review`;
const OUT = 'test-results/review-photos';

// `pnpm test:e2e`의 `firebase emulators:exec`가 FIRESTORE_EMULATOR_HOST를 넣어 준다. 에뮬레이터에만 쓴다.
const db = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('에뮬레이터에서만 돕니다');
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-newsroom' });
  return getFirestore(app);
};

/** 잡음을 넣은 가짜 사진. 잡음이 많아 품질을 낮춰야 800KB 아래로 들어간다. */
const fakePhoto = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: '#888',
      noise: { type: 'gaussian', mean: 128, sigma: 40 },
    },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

test.beforeAll(async () => {
  const seed = await db().doc(`events/${SEED.eventId}`).get();
  await db()
    .doc(`events/${EVENT_ID}`)
    .set({ ...seed.data(), title: '사진 시험 행사 (예시)' });
});

test.afterAll(async () => {
  const photos = await db().collection(`events/${EVENT_ID}/photos`).get();
  for (const d of photos.docs) {
    await db().doc(`${d.ref.path}/blob/full`).delete();
    await d.ref.delete();
  }
  await db().doc(`posts/${POST_ID}`).delete();
  await db().doc(`events/${EVENT_ID}`).delete();
});

test('사진을 줄여 올리고 키보드로 고르고 순서를 바꾸며, 사진 카드는 원본 JPEG로 보인다', async ({
  page,
}) => {
  mkdirSync(OUT, { recursive: true });
  await loginAs(page, SEED.operator);
  await page.goto(`/events/${EVENT_ID}?tab=review`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('사진 시험 행사 (예시)');

  await page.locator('input[type="file"][accept="image/*"]').setInputFiles([
    { name: 'wide.jpg', mimeType: 'image/jpeg', buffer: await fakePhoto(4000, 3000) },
    { name: 'tall.jpg', mimeType: 'image/jpeg', buffer: await fakePhoto(1500, 3000) },
    { name: 'small.jpg', mimeType: 'image/jpeg', buffer: await fakePhoto(800, 1000) },
  ]);
  await expect(page.getByRole('status').filter({ hasText: '사진 3장을 올렸습니다.' })).toBeVisible({
    timeout: 30_000,
  });
  await expect(page.getByText('고른 사진 0장 / 올린 사진 3장')).toBeVisible();

  await page.getByRole('button', { name: '사진 2', exact: true }).click();
  // 키보드로도 고른다.
  await page.getByRole('button', { name: '사진 3', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: '사진 3, 2번째로 고름' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: '앞으로 (사진 3)' }).click();
  await expect(page.getByRole('button', { name: '사진 3, 1번째로 고름' })).toBeVisible();
  await expect(page.getByRole('button', { name: '사진 2, 2번째로 고름' })).toBeVisible();
  await expect(page.getByText('고른 사진 2장 / 올린 사진 3장')).toBeVisible();
  await page
    .getByRole('heading', { name: '후기 사진' })
    .locator('xpath=../..')
    .screenshot({ path: `${OUT}/grid.png` });

  // 저장된 원본은 1080×1350 JPEG이고 800KB 이하다.
  const photos = (await db().collection(`events/${EVENT_ID}/photos`).get()).docs;
  expect(photos).toHaveLength(3);
  for (const d of photos) {
    const data = (await db().doc(`${d.ref.path}/blob/full`).get()).data()?.data as Buffer;
    expect(data.length).toBeLessThanOrEqual(800_000);
    expect(await sharp(data).metadata()).toMatchObject({ width: 1080, height: 1350 });
  }

  // 고른 순서대로 사진 카드를 끼운 가짜 글.
  const chosen = photos
    .filter((d) => d.data().selectedOrder !== null)
    .sort((a, b) => a.data().selectedOrder - b.data().selectedOrder);
  const seedPost = (await db().doc(`posts/${SEED.draftPostId}`).get()).data() ?? {};
  const text = (n: number) => ({
    title: `사진 시험 ${n}`,
    body: '가짜 후기 카드입니다',
    alt: `「사진 시험 ${n}」이 적힌 카드`,
  });
  await db()
    .doc(`posts/${POST_ID}`)
    .set({
      ...seedPost,
      eventId: EVENT_ID,
      stage: 'review',
      status: 'draft',
      content: {
        instagram: {
          slides: [
            text(1),
            ...chosen.map((d) => ({
              title: '',
              body: '',
              alt: '행사장 모습을 담은 가짜 사진',
              photo: { eventId: EVENT_ID, photoId: d.id },
            })),
            text(2),
          ],
          caption: '가짜 캡션',
        },
        threads: { text: '가짜 스레드 글' },
      },
    });
  await page.goto(`/posts/${POST_ID}`);
  // 넓은 화면에서는 「카드」 패널에 카드마다 이미지와 편집 칸이 함께 있다.
  const cardPanel = page.getByRole('region', { name: '카드', exact: true });
  const cards = cardPanel.getByRole('img');
  await expect(cards).toHaveCount(4);
  const photoCard = page.getByAltText('행사장 모습을 담은 가짜 사진').first();
  await expect
    .poll(() => photoCard.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(1080);
  await cardPanel.screenshot({ path: `${OUT}/post-preview.png` });
});

test.describe('사진 카드 묶음', () => {
  const CARDS_EVENT_ID = 'e2e-photo-cards-event';
  const COLORS = [
    '#c0392b',
    '#2980b9',
    '#27ae60',
    '#8e44ad',
    '#d35400',
    '#16a085',
    '#2c3e50',
    '#f39c12',
    '#7f8c8d',
    '#e84393',
  ];

  test.beforeAll(async () => {
    const seed = await db().doc(`events/${SEED.eventId}`).get();
    const data = seed.data() ?? {};
    await db()
      .doc(`events/${CARDS_EVENT_ID}`)
      .set({
        ...data,
        title: '사진 카드 시험 행사 (예시)',
        review: { ...data.review, photoCardSizes: [] },
      });
    // 미리보기만 있는 가짜 사진 10장. 앞의 3장을 골라 둔다.
    for (const [i, background] of COLORS.entries()) {
      const thumb = await sharp({ create: { width: 270, height: 338, channels: 3, background } })
        .jpeg()
        .toBuffer();
      await db()
        .doc(`events/${CARDS_EVENT_ID}/photos/c${i}`)
        .set({
          thumb,
          width: 1080,
          height: 1350,
          size: thumb.length,
          uploadedAt: `2026-11-28T10:00:${String(i).padStart(2, '0')}.000Z`,
          uploadedBy: SEED.operator,
          selectedOrder: i < 3 ? i + 1 : null,
          usedByPostId: null,
        });
    }
  });

  test.afterAll(async () => {
    const photos = await db().collection(`events/${CARDS_EVENT_ID}/photos`).get();
    for (const d of photos.docs) await d.ref.delete();
    await db().doc(`events/${CARDS_EVENT_ID}`).delete();
  });

  test('390px에서 카드마다 장수를 고르면 묶음을 저장하고, 고른 사진을 묶음대로 다시 나눈다', async ({
    page,
  }) => {
    mkdirSync(OUT, { recursive: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await loginAs(page, SEED.operator);
    await page.goto(`/events/${CARDS_EVENT_ID}?tab=review`);
    const cards = page.getByRole('list', { name: '사진 카드' });
    await expect(cards.getByRole('listitem')).toHaveCount(3);

    await cards.getByRole('combobox', { name: '카드 1 사진 1장' }).click();
    await page.getByRole('option', { name: '2장' }).click();
    await expect(cards.getByRole('combobox', { name: '카드 1 사진 2장' })).toBeVisible();
    await expect(cards.getByRole('listitem')).toHaveCount(2);

    // 키보드로도 고른다.
    await cards.getByRole('combobox', { name: '카드 2 사진 1장' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('option', { name: '1장' })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(page.getByRole('option', { name: '2장' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(cards.getByRole('combobox', { name: '카드 2 사진 2장' })).toBeVisible();
    await expect
      .poll(async () => (await db().doc(`events/${CARDS_EVENT_ID}`).get()).data()?.review)
      .toMatchObject({ photoCardSizes: [2, 2] });

    // 사진을 더 고르면 묶음은 그대로 두고 다시 나눈다: [c0, c1], [c2, c3].
    await page.getByRole('button', { name: '사진 4', exact: true }).click();
    await expect(cards.getByRole('listitem')).toHaveCount(2);
    await expect(cards.getByRole('listitem').nth(1).locator('img')).toHaveCount(2);

    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page
      .getByRole('heading', { name: '후기 사진' })
      .locator('xpath=../..')
      .screenshot({ path: `${OUT}/cards-390.png` });

    // 사진 카드 8장을 채운 뒤 묶음을 줄여 9장이 되면 저장하지 않고 바꾼 카드 아래에 알린다.
    for (let n = 5; n <= 10; n++)
      await page.getByRole('button', { name: `사진 ${n}`, exact: true }).click();
    await expect(cards.getByRole('listitem')).toHaveCount(8);
    await cards.getByRole('combobox', { name: '카드 1 사진 2장' }).click();
    await page.getByRole('option', { name: '1장' }).click();
    const section = page.getByRole('heading', { name: '사진 카드', exact: true }).locator('..');
    const error = cards
      .getByRole('listitem')
      .first()
      .getByText('사진 카드는 8장까지입니다. 묶음을 늘리거나 사진을 빼 주세요.');
    await expect(error).toBeInViewport();
    await expect
      .poll(async () => (await db().doc(`events/${CARDS_EVENT_ID}`).get()).data()?.review)
      .toMatchObject({ photoCardSizes: [2, 2] });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.screenshot({ path: `${OUT}/cards-error-390.png` });
    await section.screenshot({ path: `${OUT}/cards-section-390.png` });
  });
});
