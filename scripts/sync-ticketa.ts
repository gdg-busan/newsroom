// 사용: pnpm tsx scripts/sync-ticketa.ts   (GitHub Actions `sync-ticketa.yml`이 부른다)
import { eventSchema } from '@/entities/event';
import {
  GenerationConflictError,
  markGenerating,
} from '@/features/generate-post/api/request-generation.server';
import { runGeneration } from '@/features/generate-post/api/run-generation.server';
import { hasReminderPost } from '@/features/sync-registrations/api/reminder-post.server';
import { syncRegistrations } from '@/features/sync-registrations/api/sync-registrations.server';
import { ticketaApiKey } from '@/shared/config/env.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { nowSeoulIso } from '@/shared/lib/date';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { createTicketaClient } from '@/shared/lib/ticketa/client.server';

const apiKey = ticketaApiKey();
if (!apiKey) {
  console.log('TICKETA_API_KEY가 없어 건너뜁니다');
  process.exit(0);
}

const db = adminDb();
const client = createTicketaClient({ apiKey, fetch });
let invalid = 0;

try {
  const result = await syncRegistrations({
    listEvents: async () =>
      (await db.collection('events').get()).docs.flatMap((d) => {
        const parsed = eventSchema.safeParse({ ...d.data(), id: d.id });
        if (parsed.success) return [parsed.data];
        invalid += 1;
        console.error(`행사 문서 형식 오류, 건너뜁니다: ${d.id}`);
        return [];
      }),
    countActiveTickets: client.countActiveTickets,
    savePatch: async (eventId, patch) => {
      await db.doc(`events/${eventId}`).update(patch);
    },
    hasReminderPost: (eventId) => hasReminderPost(db, eventId),
    requestReminder: async (eventId) => {
      // GitHub 작업을 따로 띄우지 않고 이 작업 안에서 바로 초안을 만든다.
      // 그사이 매일 일정이나 운영진이 먼저 만들었으면 다시 만들지 않는다.
      const marked = await markGenerating(
        { eventId, stage: 'deadlineReminder', onlyIfMissing: true },
        db,
      ).catch((e) => {
        if (e instanceof GenerationConflictError) return null;
        throw e;
      });
      if (marked) await runGeneration(marked.id, { db, caller: defaultClaudeCaller() });
    },
    now: nowSeoulIso,
  });
  console.log({ ...result, failed: result.failed + invalid });
  // 일부 행사가 실패해도 모두 처리한 뒤 실패로 끝내 워크플로에 드러낸다.
  if (result.failed + invalid > 0) process.exit(1);
} catch (e) {
  console.error('티켓타코 동기화 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
