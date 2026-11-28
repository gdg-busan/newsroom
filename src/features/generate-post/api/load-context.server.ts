import type { Firestore } from 'firebase-admin/firestore';
import { DEFAULT_BANNED_PHRASES } from '@/entities/post';
import { DEFAULT_NEWS_DOMAINS, settingsSchema } from '@/entities/settings';
import { type StyleSample, styleSampleSchema } from '@/entities/style-sample';

/** 글 생성에 쓰는 문체 샘플·금지 표현·소식 도메인. 설정이 없거나 배열이 비면 기본값을 쓴다. */
export async function loadGenerationContext(db: Firestore): Promise<{
  styleSamples: StyleSample[];
  bannedPhrases: string[];
  newsDomains: string[];
}> {
  const [samples, settings] = await Promise.all([
    db.collection('styleSamples').get(),
    db.doc('config/settings').get(),
  ]);
  const { bannedPhrases, newsDomains } = settingsSchema.partial().parse(settings.data() ?? {});
  return {
    styleSamples: samples.docs.map((d) => styleSampleSchema.parse({ ...d.data(), id: d.id })),
    bannedPhrases: bannedPhrases?.length ? bannedPhrases : DEFAULT_BANNED_PHRASES,
    newsDomains: newsDomains?.length ? newsDomains : DEFAULT_NEWS_DOMAINS,
  };
}
