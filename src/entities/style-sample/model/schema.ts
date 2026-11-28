import { z } from 'zod';

export const STYLE_SAMPLE_MAX_CHARS = 4000;

export const styleSampleSchema = z.object({
  id: z.string(),
  channel: z.enum(['instagram', 'threads']),
  text: z.string().max(STYLE_SAMPLE_MAX_CHARS),
  /** 예전에 등록한 샘플에는 없다. */
  createdAt: z.string().optional(),
});
export type StyleSample = z.infer<typeof styleSampleSchema>;
