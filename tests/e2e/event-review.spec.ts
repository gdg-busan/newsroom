import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import sharp from 'sharp';
import { loginAs, SEED } from './fixtures';

// 행사 후기 흐름: 사진 고르기 → 만족도 숫자 → 비교표. 설문·사진은 모두 가짜이고 Google·Claude는 부르지 않는다.
// 사진 올리기(압축·저장)와 사진 카드 미리보기는 review-photos.spec.ts, 화면 전체 캡처·axe는 screens.spec.ts가 본다.
const EVENT_ID = 'e2e-review-flow-event';
const OUT = 'test-results/event-review';
const WIDTHS = [1280, 390] as const;

const db = () => {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('에뮬레이터에서만 돕니다');
  const app = getApps()[0] ?? initializeApp({ projectId: 'demo-newsroom' });
  return getFirestore(app);
};

test.beforeAll(async () => {
  const seed = await db().doc(`events/${SEED.eventId}`).get();
  await db()
    .doc(`events/${EVENT_ID}`)
    .set({ ...seed.data(), title: '후기 흐름 시험 행사 (예시)' });
  const thumb = await sharp({
    create: { width: 270, height: 338, channels: 3, background: '#888' },
  })
    .jpeg()
    .toBuffer();
  for (const n of [1, 2, 3]) {
    await db().doc(`events/${EVENT_ID}/photos/p${n}`).set({
      thumb,
      width: 1080,
      height: 1350,
      size: 1,
      uploadedAt: new Date().toISOString(),
      uploadedBy: SEED.operator,
      selectedOrder: null,
      usedByPostId: null,
    });
  }
});

test.afterAll(async () => {
  for (const d of (await db().collection(`events/${EVENT_ID}/photos`).get()).docs)
    await d.ref.delete();
  await db().doc(`events/${EVENT_ID}`).delete();
});

test('후기 재료에서 사진을 고르고, 만족도 숫자와 비교표가 가져온 설문과 같다', async ({ page }) => {
  mkdirSync(OUT, { recursive: true });
  await loginAs(page, SEED.operator);

  // 1. 후기 재료: 사진 격자에서 두 장을 고른다.
  await page.goto(`/events/${EVENT_ID}?tab=review`);
  await expect(page.getByText('고른 사진 0장 / 올린 사진 3장')).toBeVisible();
  await page.getByRole('button', { name: '사진 1', exact: true }).click();
  await page.getByRole('button', { name: '사진 3', exact: true }).click();
  await expect(page.getByText('고른 사진 2장 / 올린 사진 3장')).toBeVisible();
  const retro = page.getByRole('region', { name: '후기 재료' });
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await retro.screenshot({ path: `${OUT}/retro-${width}.png` });
  }

  // 2. 만족도: 시드 설문(5명, 전반 5·5·4·5·3, 도움 긍정 4명, 재참여 4명)의 핵심 숫자.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/events/${SEED.eventId}?tab=review`);
  const survey = page.getByRole('region', { name: '만족도' });
  await expect(survey.getByText('응답 5명')).toBeVisible();
  const tile = (label: string) => survey.getByText(label, { exact: true }).locator('xpath=..');
  await expect(tile('응답 수')).toContainText('5');
  await expect(tile('전반 만족도')).toContainText('4.40 / 5');
  await expect(tile('도움 긍정률')).toContainText('80.0%');
  await expect(tile('재참여 의향')).toContainText('80.0%');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await survey.screenshot({ path: `${OUT}/survey-${width}.png` });
  }

  // 3. 비교표: 행사 두 개가 날짜순(10월 → 12월)이다.
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/surveys');
  const rows = page.getByRole('row');
  await expect(rows).toHaveCount(3); // 머리글 + 행사 둘
  await expect(rows.nth(1)).toContainText('지난 행사 (예시)');
  await expect(rows.nth(1)).toContainText('2026-10-10');
  await expect(rows.nth(2)).toContainText('2026-12-05');
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({ path: `${OUT}/surveys-${width}.png`, fullPage: true });
  }
});
