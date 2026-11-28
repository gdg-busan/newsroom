import { z } from 'zod';

export const styleSampleSchema = z.object({
  id: z.string(),
  channel: z.enum(['instagram', 'threads']),
  text: z.string(),
});
export type StyleSample = z.infer<typeof styleSampleSchema>;
