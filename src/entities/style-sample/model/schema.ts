import { z } from 'zod';

/** 저장 스키마는 길이를 막지 않는다. 한도는 설정의 `styleSampleMaxChars`다. */

export const styleSampleSchema = z.object({
  id: z.string(),
  channel: z.enum(['instagram', 'threads']),
  text: z.string(),
  /** 예전에 등록한 샘플에는 없다. */
  createdAt: z.string().optional(),
});
export type StyleSample = z.infer<typeof styleSampleSchema>;
