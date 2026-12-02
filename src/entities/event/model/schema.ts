import { z } from 'zod';
import { EVENT_COLORS } from '@/shared/ui/event-color';

export const PUBLIC_FIELD_KEYS = [
  'name',
  'date',
  'startTime',
  'venue',
  'signupUrl',
  'signupOpens',
  'signupCloses',
  'topic',
  'goals',
  'audience',
  'capacity',
  'program',
  'speakers',
] as const;

export type PublicFieldKey = (typeof PUBLIC_FIELD_KEYS)[number];

export const PUBLIC_FIELD_LABELS: Record<PublicFieldKey, string> = {
  name: '행사명',
  date: '날짜',
  startTime: '시작 시각',
  venue: '장소',
  signupUrl: '신청 링크',
  signupOpens: '신청 시작일',
  signupCloses: '신청 마감일',
  topic: '주제',
  goals: '목표',
  audience: '참가 대상',
  capacity: '정원',
  program: '프로그램',
  speakers: '연사·세션',
};

export const publicFieldSchema = z.object({ value: z.string(), confirmed: z.boolean() });
export type PublicField = z.infer<typeof publicFieldSchema>;
/** 나중에 더한 항목(신청 시작일·마감일)이 없는 예전 문서는 빈 값·미확정으로 읽는다. */
const storedPublicField = publicFieldSchema.default({ value: '', confirmed: false });

/** 티켓타코 연결. 인원 집계와 동기화 시각만 둔다(참가자 정보는 저장하지 않는다). */
export const ticketaLinkSchema = z.object({
  eventId: z.string().nullable(),
  registeredCount: z.number().int().nonnegative().nullable(),
  syncedAt: z.string().nullable(),
});
export type TicketaLink = z.infer<typeof ticketaLinkSchema>;
export const EMPTY_TICKETA: TicketaLink = { eventId: null, registeredCount: null, syncedAt: null };

/** 인스타그램 카드 테마. */
export const CARD_THEMES = ['buildWithAi', 'ioExtended', 'devfest'] as const;
export type CardTheme = (typeof CARD_THEMES)[number];
export const CARD_THEME_LABELS: Record<CardTheme, string> = {
  buildWithAi: 'Build with AI',
  ioExtended: 'I/O Extended',
  devfest: 'DevFest',
};

export const eventSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(['planning', 'open', 'done']),
  /** 행사 색. 색을 정하기 전에 만든 문서는 Blue로 읽는다. */
  color: z.enum(EVENT_COLORS).default('blue'),
  /** 카드 테마. 정하기 전에 만든 문서는 Build with AI로 읽는다. */
  cardTheme: z.enum(CARD_THEMES).default('buildWithAi'),
  public: z.object(
    Object.fromEntries(PUBLIC_FIELD_KEYS.map((k) => [k, storedPublicField])) as Record<
      PublicFieldKey,
      typeof storedPublicField
    >,
  ),
  ticketa: ticketaLinkSchema.default(EMPTY_TICKETA),
  /**
   * 후기 재료의 링크와 사진 카드 묶음. 없거나 일부만 있는 문서는 빈 값으로 읽는다.
   * `photoCardSizes`는 카드마다 넣을 사진 수(1·2·4)다. 고른 순서대로 앞 카드부터 채운다(`groupPhotoCards`).
   */
  review: z
    .object({
      albumUrl: z.string().default(''),
      sheetUrl: z.string().default(''),
      photoCardSizes: z.array(z.number()).default([]),
    })
    .default({ albumUrl: '', sheetUrl: '', photoCardSizes: [] }),
  purpose: z.string(),
  retro: z.string(),
  surveySummary: z.string(),
  createdAt: z.string(),
  /** 자동 일정(`./schedule`). 단계마다 따로 읽어 깨진 단계만 꺼진 기본값으로 본다. 없으면 모든 단계가 꺼진 기존 행사다. */
  schedule: z.record(z.string(), z.unknown()).optional(),
});
export type Event = z.infer<typeof eventSchema>;

/** 경로 `events/{id}/private/ops`. SNS 생성 코드는 읽지 않는다. */
export const eventOpsSchema = z.object({
  budget: z.string(),
  contacts: z.string(),
  notes: z.string(),
});
export type EventOps = z.infer<typeof eventOpsSchema>;
