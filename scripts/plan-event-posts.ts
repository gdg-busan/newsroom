// 사용: pnpm tsx scripts/plan-event-posts.ts   (GitHub Actions `plan-event-posts.yml`이 부른다)
// Claude를 부르지 않는다. 생성은 웹훅·「지금 만들기」와 같은 경로로 `generate.yml`에 넘긴다.
// 계획 뒤에 후기 사진 정리(`cleanupReviewPhotos`)를 돌린다.
import { eventSchema } from '@/entities/event';
import { listEventPhotos } from '@/entities/review-photo/api/photo-repo.server';
import { effectiveAutoSchedule } from '@/entities/settings';
import { requestIfMissing } from '@/features/generate-post/api/request-generation.server';
import { planEventPosts } from '@/features/plan-event-posts/api/plan-event-posts.server';
import { cleanupReviewPhotos } from '@/features/upload-review-photos/api/cleanup.server';
import { githubDispatchToken } from '@/shared/config/env.server';
import { seoulToday } from '@/shared/lib/date';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const db = adminDb();
const token = githubDispatchToken();
let invalid = 0;

try {
  const result = await planEventPosts(
    {
      listEvents: async () =>
        (await db.collection('events').get()).docs.flatMap((d) => {
          const parsed = eventSchema.safeParse({ ...d.data(), id: d.id });
          if (parsed.success) return [parsed.data];
          invalid += 1;
          console.error(`행사 문서 형식 오류, 건너뜁니다: ${d.id}`);
          return [];
        }),
      autoSchedule: effectiveAutoSchedule((await db.doc('config/settings').get()).data()),
      existingPostIds: async (eventId) =>
        new Set(
          (await db.collection('posts').where('eventId', '==', eventId).get()).docs.map(
            (d) => d.id,
          ),
        ),
      listPhotos: (eventId) => listEventPhotos(db, eventId),
      request: (input) => requestIfMissing(input, { db, token }),
    },
    seoulToday(),
  );
  console.log(result);
  let cleanupFailed = 0;
  try {
    const { deleted } = await cleanupReviewPhotos(db, new Date());
    console.log(`후기 사진 정리: ${deleted}장 지움`);
  } catch (e) {
    cleanupFailed = 1;
    console.error('후기 사진 정리 실패', e instanceof Error ? e.name : 'unknown');
  }
  const failed =
    Object.values(result.skipped).filter((r) => r === 'failed').length + invalid + cleanupFailed;
  // 일부가 실패해도 모두 처리한 뒤 실패로 끝내 워크플로에 드러낸다.
  if (failed > 0) process.exit(1);
} catch (e) {
  console.error('자동 일정 작업 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
