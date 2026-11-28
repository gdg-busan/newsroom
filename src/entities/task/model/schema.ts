import { z } from 'zod';

export const taskSchema = z.object({
  id: z.string(),
  title: z.string(),
  assigneeEmail: z.string().nullable(),
  due: z.string().nullable(),
  status: z.enum(['open', 'done', 'onHold']),
  eventId: z.string().nullable(),
  meetingId: z.string(),
  carriedFrom: z.array(z.string()),
});
export type Task = z.infer<typeof taskSchema>;
