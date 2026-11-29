import type { Firestore } from 'firebase-admin/firestore';
import { postSchema } from '@/entities/post';
import type { WeeklyNewsDeps } from '@/features/collect-news/api/run-weekly-news.server';
import { loadGenerationContext } from '@/features/generate-post/api/load-context.server';
import { generatePost } from '@/features/generate-post/api/pipeline.server';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { getSpentAndCap } from '@/shared/lib/claude/usage-repo.server';

/** 주간 소식 작업과 「새 글」 소식 생성이 함께 쓰는 연결. `savePost`는 쓰는 쪽이 정한다. */
export function newsDeps(
  db: Firestore,
  caller: ClaudeCaller,
  savePost: WeeklyNewsDeps['savePost'],
): WeeklyNewsDeps {
  return {
    caller,
    generatePost,
    getSpentAndCap,
    loadPosts: async () =>
      (await db.collection('posts').get()).docs.flatMap((d) => {
        const parsed = postSchema.safeParse({ ...d.data(), id: d.id });
        if (!parsed.success) console.warn(`글 ${d.id}의 형식이 올바르지 않아 건너뜁니다`);
        return parsed.success ? [parsed.data] : [];
      }),
    loadContext: () => loadGenerationContext(db),
    savePost,
  };
}
