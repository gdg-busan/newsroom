// 사용: pnpm tsx scripts/run-generation.ts --postId <id>   (GitHub Actions `generate.yml`이 부른다)
import { parseArgs } from 'node:util';
import { runGeneration } from '@/features/generate-post/api/run-generation.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const { postId } = parseArgs({ options: { postId: { type: 'string' } } }).values;
if (!postId || !/^[A-Za-z0-9_-]{1,64}$/.test(postId)) {
  console.error('--postId가 올바르지 않습니다');
  process.exit(1);
}

try {
  await runGeneration(postId, { db: adminDb(), caller: defaultClaudeCaller() });
} catch (e) {
  console.error('초안 생성 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
