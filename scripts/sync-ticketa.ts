// 사용: pnpm tsx scripts/sync-ticketa.ts   (GitHub Actions `sync-ticketa.yml`이 부른다)
import { eventSchema } from '@/entities/event';
import { markGenerating } from '@/features/generate-post/api/request-generation.server';
import { runGeneration } from '@/features/generate-post/api/run-generation.server';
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
const reminderId = (eventId: string) => `${eventId}__deadlineReminder`;

try {
  const result = await syncRegistrations({
    listEvents: async () =>
      (await db.collection('events').get()).docs.map((d) =>
        eventSchema.parse({ ...d.data(), id: d.id }),
      ),
    countActiveTickets: client.countActiveTickets,
    savePatch: async (eventId, patch) => {
      await db.doc(`events/${eventId}`).update(patch);
    },
    hasReminderPost: async (eventId) => {
      const snap = await db.doc(`posts/${reminderId(eventId)}`).get();
      return snap.exists && snap.data()?.status !== 'rejected';
    },
    requestReminder: async (eventId) => {
      // GitHub 작업을 따로 띄우지 않고 이 작업 안에서 바로 초안을 만든다.
      const { id } = await markGenerating({ eventId, stage: 'deadlineReminder' }, db);
      await runGeneration(id, { db, caller: defaultClaudeCaller() });
    },
    now: nowSeoulIso,
  });
  console.log(result);
} catch (e) {
  console.error('티켓타코 동기화 실패', e instanceof Error ? e.name : 'unknown');
  process.exit(1);
}
process.exit(0);
