import { z } from 'zod';
import { PUBLIC_FIELD_KEYS } from '@/entities/event/@x/post';
import { channelPublishSchema } from '@/shared/lib/meta';
import type { EventColor } from '@/shared/ui/event-color';
import { CARD_LAYOUTS } from './card-layout';
import { DEFAULT_MAX_EMOJI } from './voice-checks';

/** 행사 글 단계. 게시 순서대로 둔다. 카운트다운은 D-값마다 글이 하나씩이다. */
export const EVENT_STAGES = [
  'teaser',
  'recruitOpen',
  'speakerCall',
  'deadlineReminder',
  'countdown',
  'dayBefore',
  'review',
] as const;
export type EventStage = (typeof EVENT_STAGES)[number];

export const STAGE_LABELS: Record<EventStage, string> = {
  teaser: '광고',
  recruitOpen: '모집 오픈',
  speakerCall: '발표자 모집',
  deadlineReminder: '마감 리마인드',
  countdown: '카운트다운',
  dayBefore: '전날 안내',
  review: '회고',
};

/** 단계 이름. 카운트다운은 D-값을 붙인다(예: 「카운트다운 D-7」). */
export const stageLabel = (stage: EventStage, day?: number | null) =>
  stage === 'countdown' && day ? `${STAGE_LABELS[stage]} D-${day}` : STAGE_LABELS[stage];

/** 행사·단계(카운트다운은 D-값)마다 글은 하나다. id를 고정해 동시에 요청해도 중복이 생기지 않는다. */
export const stagePostId = (eventId: string, stage: EventStage, day?: number) =>
  stage === 'countdown' ? `${eventId}__countdown_d${day}` : `${eventId}__${stage}`;

export const POST_KINDS = ['event', 'news', 'recruit', 'teamIntro', 'notice'] as const;
export type PostKind = (typeof POST_KINDS)[number];
/** 행사 없이 「새 글」에서 만드는 종류. */
export const STANDALONE_KINDS = ['news', 'recruit', 'teamIntro', 'notice'] as const;
export type StandaloneKind = (typeof STANDALONE_KINDS)[number];
/** 운영진이 쓴 사실 메모를 재료로 쓰는 종류. */
export const MEMO_KINDS = ['recruit', 'teamIntro', 'notice'] as const;
export type MemoKind = (typeof MEMO_KINDS)[number];
export const isMemoKind = (kind: PostKind): kind is MemoKind =>
  (MEMO_KINDS as readonly string[]).includes(kind);

export const POST_KIND_LABELS: Record<PostKind, string> = {
  event: '행사 글',
  news: '기술 소식',
  recruit: '모집 공고',
  teamIntro: '운영진 소개',
  notice: '공지',
};

/** 일반 글은 행사 색 대신 종류별 고정 색을 쓴다(설계자 판단). 소식은 예전 `NEWS_COLOR`와 같다. */
export const STANDALONE_KIND_COLORS: Record<StandaloneKind, EventColor> = {
  news: 'green',
  recruit: 'blue',
  teamIntro: 'yellow',
  notice: 'red',
};

/** 행사 없는 글을 부르는 이름. 기술 소식은 예전처럼 「빌더 노트」다. */
export const standaloneLabel = (kind: PostKind) =>
  kind === 'news' ? '빌더 노트' : POST_KIND_LABELS[kind];

/** 글의 색. 행사 글은 행사 색(없으면 `fallback`), 일반 글은 종류 색. */
export const postColor = (
  kind: PostKind,
  eventColor: EventColor | undefined,
  fallback: EventColor,
) => (kind === 'event' ? (eventColor ?? fallback) : STANDALONE_KIND_COLORS[kind]);

export const POST_STATUSES = [
  'generating',
  'draft',
  'needsRecheck',
  'approved',
  'posted',
  'rejected',
  'failed',
] as const;
export const postStatusSchema = z.enum(POST_STATUSES);
export type PostStatus = z.infer<typeof postStatusSchema>;

export const STATUS_LABELS: Record<PostStatus, string> = {
  generating: '생성 중',
  draft: '초안',
  needsRecheck: '재확인 필요',
  approved: '승인',
  posted: '게시 완료',
  rejected: '반려',
  failed: '실패',
};

/** 카드에 글이 다 들어가도록 거는 제한. `findLengthIssues`가 검사하고 프롬프트에도 같은 값을 적는다. */
export const SLIDE_TITLE_MAX = 40;
export const SLIDE_BODY_MAX = 180;
export const SLIDE_BODY_MAX_PARAGRAPHS = 2;
/** Instagram 캡션 2,200자, Threads 글 500자. */
export const CAPTION_MAX = 2200;
export const THREADS_MAX = 500;

/** 본문 문단 수. 문단은 빈 줄로 나눈다. */
export const bodyParagraphCount = (body: string) => body.split(/\n\s*\n/).filter(Boolean).length;

// 저장된 글은 구조만 본다. 운영진이 고친 글이 읽히지 않으면 안 되므로 빈 값·긴 값도 읽고,
// 내용 규칙은 `runChecks`가 문제로 알린다.
/** 후기 사진 참조. 사진은 `events/{eventId}/photos/{photoId}`에 있다. */
export const slidePhotoSchema = z.object({ eventId: z.string(), photoId: z.string() });
export type SlidePhoto = z.infer<typeof slidePhotoSchema>;

/** 사진 슬라이드(`photo` 있음)는 `title`이 비어 있고, `body`는 사진 설명 한 줄(없으면 빈 칸)이다. */
export const slideSchema = z.object({
  title: z.string(),
  body: z.string(),
  alt: z.string(),
  photo: slidePhotoSchema.optional(),
  /** 같은 사진 카드에 함께 그리는 나머지 사진(첫 사진은 `photo`). 예전 글과 한 장 카드에는 없다. */
  extraPhotos: slidePhotoSchema.array().optional(),
  /** 카드 틀. 예전 글에는 없고, 없으면 위치로 읽는다(`slideLayout`). */
  layout: z.enum(CARD_LAYOUTS).optional(),
  /** 제목에서 형광펜을 칠할 어절. 없으면 첫 어절. */
  highlight: z.string().optional(),
});
export type Slide = z.infer<typeof slideSchema>;

/**
 * 저장된 글의 슬라이드 수 상한. 사진 글은 표지 + 사진 8장 + 마무리로 10장이다.
 * 미확인: Instagram 캐러셀 최대 10장(문서 기준)
 */
export const SLIDES_MAX = 10;

export const postContentSchema = z.object({
  instagram: z.object({
    slides: z.array(slideSchema).min(3).max(SLIDES_MAX),
    caption: z.string(),
  }),
  threads: z.object({ text: z.string() }),
});

/**
 * Claude 생성 결과 전용. 저장된 글을 읽는 데는 `postContentSchema`를 쓴다.
 * 길이 제한은 여기서 거부하지 않는다. 형식 오류는 다시 시도 없이 생성 작업을 실패시키므로
 * `runChecks`의 길이 문제로 보고 다시 쓰기로 고친다.
 */
/** Claude가 쓰는 글자 카드의 글. 제목·본문·대체 텍스트가 모두 있어야 한다. */
export const generatedTextSlideSchema = slideSchema.omit({ photo: true, layout: true }).extend({
  alt: z.string().min(1),
  title: z.string().min(1),
  body: z.string().min(1),
});

/** 생성에서 Claude가 고르는 틀. 사진 틀은 코드가 정하므로 뺀다. 허용 여부는 `fixDisallowedLayouts`가 본다. */
const GENERATED_LAYOUTS = ['cover', 'body', 'info', 'dday', 'cta'] as const;
const generatedSlideSchema = generatedTextSlideSchema.extend({
  layout: z.enum(GENERATED_LAYOUTS),
});

export const generatedContentSchema = postContentSchema.extend({
  instagram: postContentSchema.shape.instagram.extend({
    slides: z.array(generatedSlideSchema).min(3).max(5),
  }),
});
export type PostContent = z.infer<typeof postContentSchema>;

/** 사진 카드 한 장에 그리는 사진 수의 상한. 카드 경로와 `PhotoGrid`가 같은 값을 쓴다. */
export const MAX_PHOTOS_PER_CARD = 4;

/** 슬라이드 한 장의 사진. `photo`, `extraPhotos` 순서이고 사진 카드가 아니면 빈 배열이다. */
export const slidePhotosOf = (s: Slide): SlidePhoto[] =>
  s.photo ? [s.photo, ...(s.extraPhotos ?? [])] : [];

/** 사진 카드마다의 사진 묶음. 슬라이드 순서다. */
export const photoCardsOf = (content: PostContent | null): SlidePhoto[][] =>
  content?.instagram.slides.map(slidePhotosOf).filter((c) => c.length > 0) ?? [];

/** 슬라이드 순서대로의 사진 참조. 카드마다 `photo`, `extraPhotos` 순서다. */
export const photoRefsOf = (content: PostContent | null): SlidePhoto[] =>
  photoCardsOf(content).flat();

export const hasPhotoSlides = (content: PostContent | null) => photoRefsOf(content).length > 0;

/**
 * 사진 후기 글의 Claude 생성 결과. 표지·마무리 카드와 고른 순서대로의 사진 대체 텍스트만 쓴다.
 * 사진 카드의 순서와 사진 id는 코드가 `assemblePhotoContent`로 채운다.
 */
export const generatedPhotoContentSchema = z.object({
  cover: generatedTextSlideSchema,
  closing: generatedTextSlideSchema,
  photoAlts: z.array(z.string()),
  /** 사진 카드에 올리는 설명 한 줄. 사진 순서다. */
  photoCaptions: z.array(z.string()),
  caption: z.string(),
  threads: z.object({ text: z.string() }),
});
export type GeneratedPhotoContent = z.infer<typeof generatedPhotoContentSchema>;

/**
 * 표지 → 사진 카드(`cards` 순서) → 마무리. 카드의 첫 사진은 `photo`, 나머지는 `extraPhotos`다.
 * 대체 텍스트·설명은 카드마다 하나다. 빠진 대체 텍스트는 빈 칸으로 두고 `runChecks`가 알린다.
 * 빠진 사진 설명도 빈 칸이다(설명 없이 사진만 그린다).
 */
export function assemblePhotoContent(g: GeneratedPhotoContent, cards: SlidePhoto[][]): PostContent {
  return {
    instagram: {
      slides: [
        { ...g.cover, layout: 'photoCover' },
        ...cards.map(([photo, ...extraPhotos], i) => ({
          title: '',
          body: g.photoCaptions[i] ?? '',
          alt: g.photoAlts[i] ?? '',
          photo,
          ...(extraPhotos.length > 0 && { extraPhotos }),
          layout: 'photo' as const,
        })),
        { ...g.closing, layout: 'photoClosing' },
      ],
      caption: g.caption,
    },
    threads: g.threads,
  };
}

/** `assemblePhotoContent`의 반대. 「글자 표지 → 사진 → 글자 마무리」 모양이 아니면 `null`. */
export function toPhotoDraft(c: PostContent): GeneratedPhotoContent | null {
  const slides = c.instagram.slides;
  const cover = slides[0];
  const closing = slides.at(-1);
  const middle = slides.slice(1, -1);
  if (!cover || !closing || cover.photo || closing.photo || !middle.length) return null;
  if (middle.some((s) => !s.photo)) return null;
  const text = ({ title, body, alt, highlight }: Slide) => ({
    title,
    body,
    alt,
    ...(highlight && { highlight }),
  });
  return {
    cover: text(cover),
    closing: text(closing),
    photoAlts: middle.map((s) => s.alt),
    photoCaptions: middle.map((s) => s.body),
    caption: c.instagram.caption,
    threads: c.threads,
  };
}

/** AI 수정 요청이 고치는 범위. `slide.index`는 0부터다. */
export const revisionScopeSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('all') }),
  z.object({ kind: z.literal('slide'), index: z.number().int().min(0) }),
  z.object({ kind: z.literal('caption') }),
  z.object({ kind: z.literal('threads') }),
]);
export type RevisionScope = z.infer<typeof revisionScopeSchema>;

export const revisionLogEntrySchema = z.object({
  at: z.string(),
  by: z.string(),
  scope: revisionScopeSchema,
  instruction: z.string(),
});
export type RevisionLogEntry = z.infer<typeof revisionLogEntrySchema>;

/** 수정 기록은 최근 이 건수만 남긴다. */
export const REVISION_LOG_MAX = 20;
/** 기술 소식 주제 길이 한도(설계자 판단). 폼과 요청 검증이 같이 읽는다. */
export const NEWS_TOPIC_MAX = 200;

export const postSchema = z.object({
  id: z.string(),
  kind: z.enum(POST_KINDS),
  eventId: z.string().nullable(),
  /** 행사를 지울 때 남아 있는 글에 적어 두는 행사 이름. 예전 글과 행사가 있는 글에는 없다. */
  eventTitle: z.string().optional(),
  stage: z.enum(EVENT_STAGES).nullable(),
  /** 카운트다운 글의 D-값. 다른 글에는 없다. */
  countdownDay: z.number().int().optional(),
  status: postStatusSchema,
  scheduledAt: z.string().nullable(),
  createdAt: z.string(),
  usedFields: z.array(z.enum(PUBLIC_FIELD_KEYS)),
  content: postContentSchema.nullable(),
  sources: z.array(z.string()),
  issues: z.array(z.string()),
  publishedUrls: z.object({ instagram: z.string().optional(), threads: z.string().optional() }),
  operatorMemo: z.string(),
  /** 일반 글(모집 공고·운영진 소개·공지)의 사실 메모. 생성 재료다. */
  memo: z.string().optional(),
  /** 「새 글」에서 넣은 추가 지시(톤, 강조점). 사실의 근거로 쓰지 않는다. */
  instruction: z.string().optional(),
  /** 기술 소식 글의 주제. 있으면 이 주제로 원문을 검색한다. 다른 글에는 없다. */
  topic: z.string().optional(),
  /** 「새 글」에서 넣은 희망 게시 시각(ISO). 승인 화면의 예약 일시에 채운다. */
  desiredAt: z.string().optional(),
  error: z.string().nullable(),
  /** `generating`으로 바꾼 시각(ISO). 작업이 멈췄는지 판단하는 기준이다. */
  generationStartedAt: z.string().nullable().default(null),
  /** 마지막으로 쓴 시각(ISO). 보던 글이 그사이 바뀌었는지 알아내는 데 쓴다. */
  updatedAt: z.string().nullable().default(null),
  /** 승인할 때 고른 발행 방식. 승인 전에는 `null`. */
  publishMode: z.enum(['manual', 'auto']).nullable().default(null),
  /** 글을 만들 때 쓴 재료. 운영진이 고친 뒤 `runChecks`를 다시 돌리는 데 쓴다. */
  checkContext: z
    .object({
      info: z.partialRecord(z.enum(PUBLIC_FIELD_KEYS), z.string()),
      sources: z.array(z.string()),
      material: z.string(),
      /** 메모 글이면 그 메모. 날짜·링크·연락처를 메모와 대조한다. */
      memo: z.string().optional(),
      /** 출처 말고 글에 써도 되는 링크(후기 앨범 링크). 예전 글에는 없다. */
      allowedUrls: z.array(z.string()).optional(),
      /** 캡션 이모지 한도. 생성 때 인스타그램 문체 샘플로 정한다. 예전 글은 기본값 3으로 읽는다. */
      maxEmoji: z.number().default(DEFAULT_MAX_EMOJI),
    })
    .nullable()
    .default(null),
  /** AI 수정 직전의 내용. 한 단계만 남기고, 되돌리면 비운다. */
  previousContent: postContentSchema.nullable().default(null),
  revisionLog: z.array(revisionLogEntrySchema).default([]),
  /**
   * 자동 발행의 채널별 진행 상태. 게시 작업이 쓴다. `lockedBy`(실행 id)가 `lockedUntil`(ISO)까지 이 글을 잡고,
   * 그동안 다른 실행은 잡지도 쓰지도 않는다.
   */
  publish: z
    .object({
      instagram: channelPublishSchema.nullable().default(null),
      threads: channelPublishSchema.nullable().default(null),
      lockedUntil: z.string().nullable().default(null),
      lockedBy: z.string().nullable().default(null),
    })
    .default({ instagram: null, threads: null, lockedUntil: null, lockedBy: null }),
});
export type Post = z.infer<typeof postSchema>;

/** 행사가 삭제된 글을 부르는 이름. 지울 때 이름을 남기지 못한 예전 글은 「삭제된 행사」만 쓴다. */
export const deletedEventLabel = (post: Pick<Post, 'eventTitle'>) =>
  post.eventTitle ? `삭제된 행사 · ${post.eventTitle}` : '삭제된 행사';

/** GitHub Actions 작업 제한(30분)에 여유를 더한 시간. 이보다 오래 `generating`이면 멈춘 것으로 본다. */
export const GENERATION_STALE_MS = 35 * 60 * 1000;

/** `generating`인데 시작 시각이 없거나 `GENERATION_STALE_MS`를 넘겼다. */
export function isStaleGeneration(
  post: Pick<Post, 'status' | 'generationStartedAt'>,
  now = Date.now(),
): boolean {
  if (post.status !== 'generating') return false;
  const started = post.generationStartedAt ? Date.parse(post.generationStartedAt) : Number.NaN;
  return Number.isNaN(started) || now - started > GENERATION_STALE_MS;
}

/** 채널 상태는 있는지만 본다. 서버가 검증 전 문서 데이터로도 부를 수 있게 넓게 받는다. */
type PublishState = {
  status: PostStatus;
  publish: { instagram: unknown; threads: unknown; lockedUntil: string | null };
};

/** 자동 발행 작업이 이 글을 잡고 있다(`lockedUntil`이 미래). */
export const isPublishLocked = (p: Pick<PublishState, 'publish'>, now = Date.now()) =>
  !!p.publish.lockedUntil && Date.parse(p.publish.lockedUntil) > now;

/**
 * 게시했거나 외부(Instagram·Threads)에 닿았을 수 있는 글. 지우거나 처음부터 다시 만들지 않는다.
 * 컨테이너·미디어 id는 지우지 않고 표시만 바꾼다는 규칙(Task 17)과 같은 이유다.
 */
export const hasReachedChannels = (p: PublishState) =>
  p.status === 'posted' || !!p.publish.instagram || !!p.publish.threads;

/**
 * 다시 만들 수 없는 이유. 게시했거나 채널에 보내기 시작한 글은 내용이 바뀌면 올라간 게시물과 어긋나고,
 * 발행 작업이 잡은 글은 그 작업과 겹친다. 화면과 서버(`markGenerating`·`markStandaloneRegenerating`)가 같이 쓴다.
 */
export function regenerateBlockedReason(p: PublishState, now = Date.now()): string | null {
  if (p.status === 'posted') return '게시한 글은 다시 만들 수 없습니다';
  if (p.publish.instagram || p.publish.threads)
    return '이미 인스타그램·스레드로 보내기 시작한 글은 다시 만들 수 없습니다';
  if (isPublishLocked(p, now)) return '발행 중인 글이라 다시 만들 수 없습니다';
  return null;
}
