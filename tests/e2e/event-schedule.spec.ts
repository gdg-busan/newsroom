import { expect, type Page, test } from '@playwright/test';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { initialSchedule, PUBLIC_FIELD_KEYS } from '@/entities/event';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings';
import { addSeoulDays, nowSeoulIso, seoulToday } from '@/shared/lib/date';
import { loginAs, SEED } from './fixtures';

test.describe.configure({ mode: 'serial', retries: 0 });

const SCREENS = '.superpowers/sdd/2026-11-28-editorial-redesign/task-26-screens';
const EVENT_ID = 'e2e-schedule-event';

async function capture(page: Page, name: string) {
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    // 표는 자기 영역 안에서만 가로로 스크롤하고 화면 전체는 넘치지 않는다.
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    );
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

// 행사 10일 전: 광고(21일 전)는 지남, 카운트다운 D-7은 곧 생성, 장소가 미확정이라 전날 안내는 확정 필요.
const confirmed: Record<string, string> = {
  name: '일정 확인 행사 (예시)',
  date: addSeoulDays(seoulToday(), 10),
  signupUrl: 'https://example.com/schedule',
};

test.beforeAll(async () => {
  await db()
    .doc(`events/${EVENT_ID}`)
    .set({
      title: '일정 확인 행사 (예시)',
      status: 'planning',
      color: 'green',
      public: Object.fromEntries(
        PUBLIC_FIELD_KEYS.map((k) => [k, { value: confirmed[k] ?? '', confirmed: k in confirmed }]),
      ),
      ticketa: { eventId: null, registeredCount: null, syncedAt: null },
      purpose: '',
      retro: '',
      surveySummary: '',
      createdAt: nowSeoulIso(),
      schedule: initialSchedule(DEFAULT_AUTO_SCHEDULE, true),
    });
});

test.afterAll(async () => {
  for (const d of (await db().collection('posts').where('eventId', '==', EVENT_ID).get()).docs)
    await d.ref.delete();
  await db().doc(`events/${EVENT_ID}`).delete();
});

test('자동 일정 표에서 지남·확정 필요를 보고, 단계를 켜고 지난 단계를 지금 만든다', async ({
  page,
}) => {
  await loginAs(page, SEED.operator);
  await expect(page).toHaveURL(/\/$/);
  await page.goto(`/events/${EVENT_ID}`);
  await page.getByRole('tab', { name: /일정·글/ }).click();
  await expect(page).toHaveURL(/\?tab=posts$/);

  const row = (name: string) =>
    page.getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });
  await expect(row('광고').getByText('지남')).toBeVisible();
  await expect(row('전날 안내').getByText('확정 필요')).toBeVisible();
  await expect(row('카운트다운 D-7').getByText('곧 생성')).toBeVisible();
  await capture(page, 'schedule');

  // 저장된 일정이 다시 읽혀야 체크가 바뀐다(제어 컴포넌트). `check()`는 바로 바뀌기를 기대하므로 누르고 기다린다.
  const speaker = page.getByRole('checkbox', { name: '발표자 모집 켜기' });
  await speaker.click();
  await expect(speaker).toBeChecked();
  await expect(
    page.getByRole('status').filter({ hasText: '발표자 모집 단계를 켰습니다' }),
  ).toBeVisible();
  await expect
    .poll(
      async () => (await db().doc(`events/${EVENT_ID}`).get()).data()?.schedule.speakerCall.enabled,
    )
    .toBe(true);

  await page.getByRole('button', { name: '광고 지금 만들기' }).click();
  await page.getByLabel('광고 운영진 메모(선택)').fill('첫 소식이라 짧게');
  await capture(page, 'schedule-expander');
  await page.getByRole('button', { name: '만들기 시작' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: '광고 초안을 만들기 시작했습니다' }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: '광고 글 보기' })).toBeVisible();
  expect((await db().doc(`posts/${EVENT_ID}__teaser`).get()).data()).toMatchObject({
    operatorMemo: '첫 소식이라 짧게',
    scheduledAt: null,
  });

  // 글이 생긴 단계는 「다시 만들기」다. 만드는 중에는 막고 이유를 보인다.
  const again = page.getByRole('button', { name: '광고 다시 만들기' });
  await expect(again).toHaveAttribute('aria-disabled', 'true');
  await expect(again).toHaveAccessibleDescription('글을 만드는 중입니다');

  await page.getByLabel('더할 D-값').fill('5');
  await page.getByRole('button', { name: 'D-값 더하기' }).click();
  await expect(page.getByRole('rowheader', { name: '카운트다운 D-5' })).toBeVisible();
  await capture(page, 'schedule-after');
});
