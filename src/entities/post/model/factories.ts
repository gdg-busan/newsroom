import type { Post, PostContent } from './schema';

export function sampleContent(): PostContent {
  return {
    instagram: {
      slides: (['cover', 'body', 'cta'] as const).map((layout, i) => ({
        title: `제목 ${i + 1}`,
        body: `본문 ${i + 1}`,
        alt: `「제목 ${i + 1}」과 「본문 ${i + 1}」이 적힌 카드`,
        layout,
      })),
      caption: '캡션',
    },
    threads: { text: '스레드 글' },
  };
}

/** 표지 → 사진 2장 → 마무리. 사진 슬라이드는 제목·본문이 비어 있다. */
export function samplePhotoContent(): PostContent {
  const text = (n: number) => ({
    title: `제목 ${n}`,
    body: `본문 ${n}`,
    alt: `「제목 ${n}」과 「본문 ${n}」이 적힌 카드`,
  });
  const photo = (photoId: string) => ({
    title: '',
    body: '',
    alt: '발표자가 화면 앞에서 설명하는 행사 사진',
    photo: { eventId: 'e1', photoId },
  });
  return {
    instagram: { slides: [text(1), photo('ph1'), photo('ph2'), text(2)], caption: '캡션' },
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
