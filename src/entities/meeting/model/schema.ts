import { z } from 'zod';

export const SECTION_KEYS = ['followUp', 'newBusiness', 'memo', 'nextWeek', 'todo'] as const;
export type SectionKey = (typeof SECTION_KEYS)[number];

export const SECTION_LABELS: Record<SectionKey, string> = {
  followUp: '지난 회의 팔로우업',
  newBusiness: '새 비즈니스',
  memo: '메모',
  nextWeek: '다음주 정해야하는거',
  todo: 'TODO',
};

export const MEETING_DURATIONS = [30, 60, 90, 120] as const;
export const DEFAULT_DURATION = 60;

export const meetingCalendarSchema = z.discriminatedUnion('status', [
  z.object({
    status: z.literal('created'),
    eventId: z.string(),
    htmlLink: z.string(),
    meetUrl: z.string(),
  }),
  z.object({
    status: z.literal('failed'),
    reason: z.enum(['notConnected', 'reauth', 'error']),
  }),
]);
export type MeetingCalendar = z.infer<typeof meetingCalendarSchema>;

export const meetingSchema = z.object({
  id: z.string(),
  eventId: z.string().nullable(),
  title: z.string(),
  heldAt: z.string(),
  attendees: z.array(z.string()),
  status: z.enum(['open', 'closed']),
  durationMinutes: z.number().int().optional(),
  calendar: meetingCalendarSchema.optional(),
});
export type Meeting = z.infer<typeof meetingSchema>;

/** 경로 `meetings/{id}/blocks/{blockId}` */
export const blockSchema = z.object({
  id: z.string(),
  section: z.enum(SECTION_KEYS),
  order: z.number(),
  text: z.string(),
  authorEmail: z.string(),
  updatedAt: z.number(),
  editingBy: z.string().nullable(),
  editingUntil: z.number().nullable(),
});
export type Block = z.infer<typeof blockSchema>;
