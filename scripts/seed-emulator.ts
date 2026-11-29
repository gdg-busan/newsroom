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
// 카드 틀 바꾸기 E2E 전용 글. 다른 흐름이 건드리지 않는다.
batch.set(
  db.doc(`posts/${SEED.layoutPostId}`),
  post({ stage: 'speakerCall', status: 'draft', usedFields: [], scheduledAt: null }),
);
batch.set(
  db.doc(`posts/${SEED.countdownPostId}`),
  post({ stage: 'countdown', countdownDay: 7, status: 'draft', usedFields: [], scheduledAt: null }),
);
// 만족도 대시보드 화면용 가짜 설문. 응답 값은 모두 지어낸 것이다.
batch.set(db.doc(`surveys/${SEED.eventId}`), {
  eventId: SEED.eventId,
  sheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-id/edit',
  sheetTitle: '가짜 응답 시트 (예시)',
  importedAt: now,
  importedBy: SEED.operator,
  responseCount: 5,
  columns: [
    { header: '전반 만족도', kind: 'scale', category: 'overall' },
    { header: '세션 내용·구성', kind: 'scale', category: 'content' },
    { header: '주제 적합도', kind: 'scale', category: 'relevance' },
    { header: '도움 정도', kind: 'scale', category: 'usefulness' },
    { header: '이해도', kind: 'scale', category: 'difficulty' },
    { header: '운영 [다과]', kind: 'scale', category: 'ops', opsLabel: '다과' },
    { header: '운영 [안내]', kind: 'scale', category: 'ops', opsLabel: '안내' },
    { header: '다시 참여하시겠어요?', kind: 'choice', category: 'revisit', positiveValues: ['예'] },
    { header: '좋았던 점', kind: 'text', category: 'good' },
    { header: '개선할 점', kind: 'text', category: 'improve' },
  ],
  responses: [
    { '0': 5, '1': 5, '2': 5, '3': 5, '4': 1, '5': 4, '6': 5, '7': '예', '8': '발표가 쉬웠습니다' },
    {
      '0': 5,
      '1': 4,
      '2': 5,
      '3': 4,
      '4': 3,
      '5': 5,
      '6': 4,
      '7': '예',
      '9': '시간이 모자랐습니다',
    },
    { '0': 4, '1': 4, '2': 4, '3': 4, '4': 2, '5': 3, '6': 4, '7': '예', '8': '간식이 좋았습니다' },
    { '0': 5, '1': 5, '2': 4, '3': 5, '4': 4, '5': 3, '6': 5, '7': '예' },
    {
      '0': 3,
      '1': 3,
      '2': 3,
      '3': 3,
      '4': 5,
      '5': 2,
      '6': 3,
      '7': '아니오',
      '9': '자리가 좁았습니다',
    },
  ],
  truncated: false,
  themes: {
    good: [{ keyword: '발표', summary: '발표가 쉽고 명확했다는 의견', count: 2 }],
    improve: [{ keyword: '시간', summary: '질의응답 시간이 모자랐다는 의견', count: 2 }],
    topics: [{ keyword: '실습', summary: '직접 해 보는 순서를 바란다는 의견', count: 1 }],
    insights: ['질의응답 시간을 늘리고 좌석 배치를 넓게 잡습니다.'],
  },
  themesAt: now,
});
// 비교표용 지난 행사와 두 번째 가짜 설문. 응답 값은 모두 지어낸 것이다.
batch.set(db.doc('events/e2e-past-event'), {
  title: '지난 행사 (예시)',
  status: 'planning',
  color: 'green',
  public: {
    ...Object.fromEntries(PUBLIC_FIELD_KEYS.map((k) => [k, { value: '', confirmed: false }])),
    date: { value: '2026-10-10', confirmed: true },
  },
  ticketa: { eventId: null, registeredCount: null, syncedAt: null },
  purpose: '',
  retro: '',
  surveySummary: '',
  createdAt: now,
});
batch.set(db.doc('surveys/e2e-past-event'), {
  eventId: 'e2e-past-event',
  sheetUrl: 'https://docs.google.com/spreadsheets/d/fake-sheet-id-2/edit',
  sheetTitle: '가짜 응답 시트 2 (예시)',
  importedAt: now,
  importedBy: SEED.operator,
  responseCount: 2,
  columns: [
    { header: '전반 만족도', kind: 'scale', category: 'overall' },
    { header: '운영 [안내]', kind: 'scale', category: 'ops', opsLabel: '안내' },
    { header: '다시 참여하시겠어요?', kind: 'choice', category: 'revisit', positiveValues: ['예'] },
  ],
  responses: [
    { '0': 4, '1': 3, '2': '예' },
    { '0': 5, '1': 4, '2': '아니오' },
  ],
  truncated: false,
  themes: null,
  themesAt: null,
});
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
// 설정 「Claude 모델」의 저장 목록(가상 모델). 방금 받은 것으로 두어 E2E가 Models API를 부르지 않는다.
const allKinds = { extract: true, eventPost: true, news: true, revise: true, survey: true };
batch.set(db.doc('system/claudeModels'), {
  fetchedAt: new Date().toISOString(),
  models: [
    {
      id: 'claude-opus-5-5',
      displayName: 'Claude Opus 5.5',
      createdAt: '2026-10-01T00:00:00Z',
      maxInputTokens: 200000,
      maxTokens: 64000,
      eligible: allKinds,
      efforts: ['low', 'medium', 'high', 'max'],
    },
    {
      id: 'claude-sonnet-5-5',
      displayName: 'Claude Sonnet 5.5',
      createdAt: '2026-10-01T00:00:00Z',
      maxInputTokens: 200000,
      maxTokens: 64000,
      eligible: allKinds,
      efforts: ['low', 'medium', 'high'],
    },
    {
      id: 'claude-example-9',
      displayName: 'Claude Example 9',
      createdAt: '2026-11-01T00:00:00Z',
      maxInputTokens: 200000,
      maxTokens: 64000,
      eligible: { ...allKinds, eventPost: false },
      efforts: ['high'],
    },
  ],
});
await batch.commit();
console.log('에뮬레이터에 E2E 시드를 넣었습니다');
