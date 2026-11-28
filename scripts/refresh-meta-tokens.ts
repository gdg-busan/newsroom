// 사용: pnpm tsx scripts/refresh-meta-tokens.ts   (GitHub Actions `refresh-meta-tokens.yml`이 매주 부른다)
import {
  defaultRefreshDeps,
  refreshTokens,
} from '@/features/publish-post/api/refresh-tokens.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

try {
  const result = await refreshTokens(defaultRefreshDeps(adminDb()), new Date());
  console.log(result);
  if (result.failed > 0) process.exit(1);
} catch (e) {
  console.error('토큰 갱신 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
