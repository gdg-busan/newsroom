import { z } from 'zod';
import { EVENT_COLORS } from '@/shared/ui/event-color';

export const PUBLIC_FIELD_KEYS = [
  'name',
  'date',
  'startTime',
  'venue',
  'signupUrl',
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
  topic: '주제',
  goals: '목표',
  audience: '참가 대상',
  capacity: '정원',
  program: '프로그램',
  speakers: '연사·세션',
};

export const publicFieldSchema = z.object({ value: z.string(), confirmed: z.boolean() });
export type PublicField = z.infer<typeof publicFieldSchema>;

/** 티켓타코 연결. 인원 집계와 동기화 시각만 둔다(참가자 정보는 저장하지 않는다). */
export const ticketaLinkSchema = z.object({
  eventId: z.string().nullable(),
  registeredCount: z.number().int().nonnegative().nullable(),
  syncedAt: z.string().nullable(),
});
export type TicketaLink = z.infer<typeof ticketaLinkSchema>;
export const EMPTY_TICKETA: TicketaLink = { eventId: null, registeredCount: null, syncedAt: null };

export const eventSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(['planning', 'open', 'done']),
  /** 행사 색. 색을 정하기 전에 만든 문서는 Blue로 읽는다. */
  color: z.enum(EVENT_COLORS).default('blue'),
  public: z.object(
    Object.fromEntries(PUBLIC_FIELD_KEYS.map((k) => [k, publicFieldSchema])) as Record<
      PublicFieldKey,
      typeof publicFieldSchema
    >,
  ),
  ticketa: ticketaLinkSchema.default(EMPTY_TICKETA),
  purpose: z.string(),
  retro: z.string(),
  surveySummary: z.string(),
  createdAt: z.string(),
});
export type Event = z.infer<typeof eventSchema>;

/** 경로 `events/{id}/private/ops`. SNS 생성 코드는 읽지 않는다. */
export const eventOpsSchema = z.object({
  budget: z.string(),
  contacts: z.string(),
  notes: z.string(),
});
export type EventOps = z.infer<typeof eventOpsSchema>;
