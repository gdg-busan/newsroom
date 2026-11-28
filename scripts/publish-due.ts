// 사용: pnpm tsx scripts/publish-due.ts   (GitHub Actions `publish.yml`이 15분마다 부른다)
import { defaultPublishDeps, runPublish } from '@/features/publish-post/api/run-publish.server';
import { appBaseUrl } from '@/shared/config/env.server';
import { cardUrl } from '@/shared/lib/cards/sign.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

try {
  const result = await runPublish(
    defaultPublishDeps(adminDb(), { cardUrl, appBaseUrl }),
    new Date(),
  );
  console.log(result);
  // 실패한 글이 있으면 워크플로를 실패로 끝내 드러낸다. 사유는 글의 `error`에 있다.
  if (result.failed > 0) process.exit(1);
} catch (e) {
  console.error('게시 작업 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
