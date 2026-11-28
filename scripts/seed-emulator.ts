// E2E용 가상 데이터를 에뮬레이터에 넣는다. `pnpm test:e2e`가 `firebase emulators:exec` 안에서 부른다.
// 실제 프로젝트에 쓰지 않도록 에뮬레이터 주소가 없으면 멈춘다.

import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { PUBLIC_FIELD_KEYS } from '@/entities/event';
import { DEFAULT_BANNED_PHRASES } from '@/entities/post';
import { DEFAULT_NEWS_DOMAINS } from '@/entities/settings';
import { nowSeoulIso, seoulDate, seoulDateTimeToIso } from '@/shared/lib/date';
import { SEED } from '../tests/e2e/fixtures';

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error('FIRESTORE_EMULATOR_HOST가 없습니다. 에뮬레이터에만 시드합니다');
}

const db = getFirestore(
  initializeApp({ projectId: process.env.GCLOUD_PROJECT ?? 'demo-newsroom' }),
);
const now = nowSeoulIso();
const today = seoulDate(now);

const publicValues: Record<string, string> = {
  name: 'Builder Day 부산 (예시)',
  date: '2026-12-05',
  startTime: '14:00',
  venue: '부산 예시홀',
  signupUrl: 'https://example.com/builder-day',
  topic: 'AI로 만드는 작은 서비스',
};

const content = {
  instagram: {
    slides: [1, 2, 3].map((n) => ({
      title: `예시 카드 ${n}`,
      body: `예시 본문 ${n}`,
      alt: `「예시 카드 ${n}」이 적힌 카드`,
    })),
    caption: '예시 캡션',
  },
  threads: { text: '예시 스레드 글' },
};

const post = (overrides: Record<string, unknown>) => ({
  kind: 'event',
  eventId: SEED.eventId,
  stage: 'recruitOpen',
  createdAt: now,
  content,
  sources: [],
  issues: [],
  publishedUrls: {},
  operatorMemo: '',
  error: null,
  generationStartedAt: null,
  updatedAt: now,
  publishMode: null,
  checkContext: null,
  previousContent: null,
  revisionLog: [],
  publish: { instagram: null, threads: null, lockedUntil: null, lockedBy: null },
  ...overrides,
});

const batch = db.batch();
batch.set(db.doc('config/settings'), {
  allowlist: [SEED.operator],
  bannedPhrases: DEFAULT_BANNED_PHRASES,
  newsDomains: DEFAULT_NEWS_DOMAINS,
  monthlyCapUsd: 100,
});
batch.set(db.doc(`events/${SEED.eventId}`), {
  title: 'Builder Day 부산 (예시)',
  status: 'planning',
  color: 'blue',
  public: Object.fromEntries(
    PUBLIC_FIELD_KEYS.map((k) => [
      k,
      { value: publicValues[k] ?? '', confirmed: k in publicValues },
    ]),
  ),
  ticketa: { eventId: null, registeredCount: null, syncedAt: null },
  purpose: '부산 개발자가 작은 서비스를 직접 만들어 본다.',
  retro: '',
  surveySummary: '',
  createdAt: now,
});
batch.set(db.doc(`events/${SEED.eventId}/private/ops`), {
  budget: '예시 예산',
  contacts: 'host@example.com',
  notes: '',
});
batch.set(db.doc(`meetings/${SEED.meetingId}`), {
  eventId: SEED.eventId,
  title: 'Builder Day 준비 회의 (예시)',
  heldAt: today,
  attendees: [SEED.operator],
  status: 'open',
});
batch.set(db.doc(`meetings/${SEED.meetingId}/blocks/b1`), {
  section: 'memo',
  order: 0,
  text: '장소 대관을 확인한다.',
  authorEmail: SEED.operator,
  updatedAt: Date.now(),
  editingBy: null,
  editingUntil: null,
});
batch.set(db.doc('tasks/e2e-task-1'), {
  title: '장소 대관 확인',
  assigneeEmail: SEED.operator,
  due: null,
  status: 'open',
  eventId: SEED.eventId,
  meetingId: SEED.meetingId,
  carriedFrom: [],
});
// 날짜를 쓴 승인 글. 흐름 테스트가 날짜를 바꾸면 재확인 필요가 된다. 달력에 보이도록 오늘로 예약한다.
batch.set(
  db.doc(`posts/${SEED.approvedPostId}`),
  post({
    status: 'approved',
    usedFields: ['name', 'date', 'venue'],
    scheduledAt: seoulDateTimeToIso(today, '10:00'),
    publishMode: 'manual',
  }),
);
batch.set(
  db.doc(`posts/${SEED.draftPostId}`),
  post({ stage: 'dayBefore', status: 'draft', usedFields: ['topic'], scheduledAt: null }),
);
batch.set(
  db.doc(`posts/${SEED.countdownPostId}`),
  post({ stage: 'countdown', countdownDay: 7, status: 'draft', usedFields: [], scheduledAt: null }),
);
// 삭제 흐름 전용 행사. 다른 흐름 테스트와 데이터를 나누려고 따로 둔다.
batch.set(db.doc(`events/${SEED.deleteEventId}`), {
  title: '삭제 시험 행사 (예시)',
  status: 'planning',
  color: 'green',
  public: Object.fromEntries(PUBLIC_FIELD_KEYS.map((k) => [k, { value: '', confirmed: false }])),
  ticketa: { eventId: null, registeredCount: null, syncedAt: null },
  purpose: '',
  retro: '',
  surveySummary: '',
  createdAt: now,
});
batch.set(db.doc(`meetings/${SEED.deleteMeetingId}`), {
  eventId: SEED.deleteEventId,
  title: '삭제 시험 회의 (예시)',
  heldAt: today,
  attendees: [SEED.operator],
  status: 'open',
});
batch.set(
  db.doc(`posts/${SEED.deleteDraftPostId}`),
  post({
    eventId: SEED.deleteEventId,
    usedFields: [],
    stage: 'speakerCall',
    status: 'draft',
    scheduledAt: null,
  }),
);
batch.set(
  db.doc(`posts/${SEED.deletePostedPostId}`),
  post({
    eventId: SEED.deleteEventId,
    usedFields: [],
    stage: 'review',
    status: 'posted',
    scheduledAt: seoulDateTimeToIso(today, '11:00'),
    publishMode: 'manual',
  }),
);
batch.set(db.doc('styleSamples/s1'), {
  channel: 'instagram',
  text: '예시 문체 샘플입니다. 짧고 친근하게 씁니다.',
  createdAt: now,
});
await batch.commit();
console.log('에뮬레이터에 E2E 시드를 넣었습니다');
