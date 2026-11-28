// 사용: pnpm tsx scripts/weekly-news.ts   (GitHub Actions `weekly-news.yml`이 부른다)
import { postSchema } from '@/entities/post';
import { styleSampleSchema } from '@/entities/style-sample';
import { runWeeklyNews } from '@/features/collect-news/api/run-weekly-news.server';
import { generatePost } from '@/features/generate-post/api/pipeline.server';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { defaultClaudeCaller, getSpentAndCap } from '@/shared/lib/claude/usage-repo.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const db = adminDb();

try {
  const result = await runWeeklyNews(
    {
      caller: defaultClaudeCaller(),
      generatePost,
      getSpentAndCap,
      loadPosts: async () =>
        (await db.collection('posts').get()).docs.map((d) =>
          postSchema.parse({ ...d.data(), id: d.id }),
        ),
      loadContext: async () => {
        const [samples, settings] = await Promise.all([
          db.collection('styleSamples').get(),
          db.doc('config/settings').get(),
        ]);
        return {
          styleSamples: samples.docs.map((d) => styleSampleSchema.parse({ ...d.data(), id: d.id })),
          bannedPhrases: settings.data()?.bannedPhrases ?? [],
          newsDomains: settings.data()?.newsDomains ?? [],
        };
      },
      savePost: async (post) => {
        await db.collection('posts').add(post);
      },
    },
    new Date(),
  );
  console.log(result);
} catch (e) {
  const soft =
    e instanceof BudgetExceededError ||
    e instanceof ClaudeRefusalError ||
    e instanceof ClaudeFormatError ||
    e instanceof ClaudeContinuationLimitError;
  console.error(
    soft ? '소식 글을 만들지 못해 건너뜁니다' : '주간 소식 작업 실패',
    e instanceof Error ? e.name : 'unknown',
  );
  process.exit(soft ? 0 : 1);
}
process.exit(0);
