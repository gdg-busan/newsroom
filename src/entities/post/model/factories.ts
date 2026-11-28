import type { Post, PostContent } from './schema';

export function sampleContent(): PostContent {
  return {
    instagram: {
      slides: [1, 2, 3].map((n) => ({
        title: `제목 ${n}`,
        body: `본문 ${n}`,
        alt: `「제목 ${n}」과 「본문 ${n}」이 적힌 카드`,
      })),
      caption: '캡션',
    },
    threads: { text: '스레드 글' },
  };
}

export function makePost(overrides: Partial<Post> = {}): Post {
  return {
    id: 'p1',
    kind: 'event',
    eventId: 'e1',
    stage: 'recruitOpen',
    status: 'draft',
    scheduledAt: null,
    createdAt: '2026-01-01T00:00:00+09:00',
    usedFields: [],
    content: sampleContent(),
    sources: [],
    issues: [],
    publishedUrls: {},
    operatorMemo: '',
    error: null,
    generationStartedAt: null,
    updatedAt: null,
    publishMode: null,
    checkContext: null,
    previousContent: null,
    revisionLog: [],
    publish: { instagram: null, threads: null, lockedUntil: null, lockedBy: null },
    ...overrides,
  };
}
