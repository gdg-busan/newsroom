// 사용: pnpm tsx scripts/run-generation.ts --postId <id>   (GitHub Actions `generate.yml`이 부른다)
import { parseArgs } from 'node:util';
import { runWeeklyNews } from '@/features/collect-news/api/run-weekly-news.server';
import { runGeneration } from '@/features/generate-post/api/run-generation.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { nowSeoulIso } from '@/shared/lib/date';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { newsDeps } from './news-deps';

const { postId } = parseArgs({ options: { postId: { type: 'string' } } }).values;
if (!postId || !/^[A-Za-z0-9_-]{1,64}$/.test(postId)) {
  console.error('--postId가 올바르지 않습니다');
  process.exit(1);
}

const db = adminDb();
const caller = defaultClaudeCaller();
try {
  await runGeneration(postId, {
    db,
    caller,
    // 「새 글」의 기술 소식은 주간 작업과 같은 함수를 한 번 돌려 이 글 문서에 채운다. 새 글을 만들지 않는다.
    runNews: async (post) => {
      const result = await runWeeklyNews(
        newsDeps(db, caller, async ({ content, issues, sources, checkContext }) => {
          await db.doc(`posts/${post.id}`).update({
            content,
            issues,
            sources,
            checkContext,
            status: 'draft',
            error: null,
            generationStartedAt: null,
            updatedAt: nowSeoulIso(),
          });
          return post.id;
        }),
        new Date(),
        { onDemand: true, instruction: post.instruction, topic: post.topic },
      );
      if (result !== 'created' && result !== 'skipped-budget' && result !== 'skipped-no-topic')
        throw new Error(`소식 작업 결과가 올바르지 않습니다: ${result}`);
      return result;
    },
  });
} catch (e) {
  console.error('초안 생성 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
