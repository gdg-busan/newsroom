import { z } from 'zod';

/** 폼에서 등록할 때와 생성 컨텍스트에 넣을 때 쓰는 한도. 저장 스키마는 길이를 막지 않는다. */
export const STYLE_SAMPLE_MAX_CHARS = 4000;

export const styleSampleSchema = z.object({
  id: z.string(),
  channel: z.enum(['instagram', 'threads']),
  text: z.string(),
  /** 예전에 등록한 샘플에는 없다. */
  createdAt: z.string().optional(),
});
export type StyleSample = z.infer<typeof styleSampleSchema>;
