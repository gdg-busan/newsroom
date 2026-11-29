import { z } from 'zod';
import { MEETING_DURATIONS, type MeetingCalendar } from '@/entities/meeting';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { inviteDeps, sendMeetingInvite } from '@/features/schedule-meeting/api/send-invite.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const bodySchema = z.strictObject({
  eventId: z.string().min(1).nullable(),
  title: z.string().trim().min(1).max(120),
  // 초까지 쓴다. 일정 끝 시각 계산(`buildCalendarEvent`)이 이 형식을 받는다.
  heldAt: z.iso.datetime({ offset: true, precision: 0 }),
  durationMinutes: z.literal(MEETING_DURATIONS),
  attendees: z.array(z.string().trim().toLowerCase()),
  sendInvite: z.boolean(),
});

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, '요청이 올바르지 않습니다');
  const { sendInvite, ...b } = body.data;
  const attendees = [...new Set(b.attendees)];

  try {
    const db = adminDb();
    const allowlist: string[] = (await db.doc('config/settings').get()).data()?.allowlist ?? [];
    if (attendees.some((e) => !allowlist.includes(e))) {
      return fail(400, '운영진 명단에 없는 참석자가 있습니다');
    }
    const ref = db.collection('meetings').doc();
    await ref.set({ ...b, attendees, status: 'open' });

    let calendar: MeetingCalendar | null = null;
    if (sendInvite) {
      // 회의는 이미 만들어졌다. 초대 결과를 쓰지 못해도 회의 id를 돌려줘 다시 만들지 않게 한다.
      // 초대 준비(`inviteDeps`)의 실패도 같은 failed로 본다.
      calendar = await Promise.resolve()
        .then(() => sendMeetingInvite(db, inviteDeps(req), ref.id))
        .catch((e) => {
          console.error('Calendar 초대 기록 실패', ref.id, e instanceof Error ? e.name : 'unknown');
          return { status: 'failed', reason: 'error' } as const;
        });
    }
    return Response.json({ id: ref.id, calendar }, { status: 201 });
  } catch (e) {
    console.error('회의 만들기 실패', e instanceof Error ? e.name : 'unknown');
    return fail(500, '회의를 만들지 못했습니다');
  }
}
