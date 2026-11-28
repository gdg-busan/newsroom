import type { Firestore } from 'firebase-admin/firestore';
import { DEFAULT_BANNED_PHRASES } from '@/entities/post';
import { DEFAULT_NEWS_DOMAINS, settingsSchema } from '@/entities/settings';
import {
  STYLE_SAMPLE_MAX_CHARS,
  type StyleSample,
  styleSampleSchema,
} from '@/entities/style-sample';

const SAMPLES_PER_CHANNEL = 5;

/** 프롬프트가 길어지지 않도록 채널마다 최신 샘플만 쓴다. createdAt이 없는 예전 샘플이 가장 오래된 것이다. */
function recentPerChannel(samples: StyleSample[]): StyleSample[] {
  return (['instagram', 'threads'] as const).flatMap((channel) =>
    samples
      .filter((s) => s.channel === channel)
      .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
      .slice(0, SAMPLES_PER_CHANNEL),
  );
}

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
    styleSamples: recentPerChannel(
      samples.docs.flatMap((d) => {
        const parsed = styleSampleSchema.safeParse({ ...d.data(), id: d.id });
        if (!parsed.success) {
          console.warn(`문체 샘플 ${d.id}의 형식이 올바르지 않아 건너뜁니다`);
          return [];
        }
        return [{ ...parsed.data, text: parsed.data.text.slice(0, STYLE_SAMPLE_MAX_CHARS) }];
      }),
    ),
    bannedPhrases: bannedPhrases?.length ? bannedPhrases : DEFAULT_BANNED_PHRASES,
    newsDomains: newsDomains?.length ? newsDomains : DEFAULT_NEWS_DOMAINS,
  };
}
