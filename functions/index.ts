import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { defineSecret, defineString } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defaultPublishDeps, runPublish } from '@/features/publish-post/api/run-publish.server';
import { appBaseUrl } from '@/shared/config/env.server';
import { cardUrl } from '@/shared/lib/cards/sign.server';

defineString('APP_BASE_URL');

export const publishDue = onSchedule(
  {
    schedule: '*/5 * * * *',
    timeZone: 'Asia/Seoul',
    region: 'asia-northeast3',
    timeoutSeconds: 1500,
    concurrency: 1,
    maxInstances: 1,
    secrets: [defineSecret('CARD_SIGNING_SECRET')],
  },
  async () => {
    const db = getFirestore(getApps()[0] ?? initializeApp());
    const result = await runPublish(
      defaultPublishDeps(db, { appBaseUrl, cardUrl }),
      new Date(),
    ).catch((error: unknown) => {
      throw new Error(`게시 작업 실패 (${error instanceof Error ? error.name : 'unknown'})`);
    });
    console.info('예약 게시 결과', result);
    if (result.failed > 0) throw new Error('예약 게시에 실패한 글이 있습니다');
  },
);
