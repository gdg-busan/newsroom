// 사용: pnpm tsx scripts/weekly-news.ts   (GitHub Actions `weekly-news.yml`이 부른다)
import { runWeeklyNews } from '@/features/collect-news/api/run-weekly-news.server';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { newsDeps } from './news-deps';

const db = adminDb();

try {
  const result = await runWeeklyNews(
    newsDeps(db, defaultClaudeCaller(), async (post) => {
      return (await db.collection('posts').add(post)).id;
    }),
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
