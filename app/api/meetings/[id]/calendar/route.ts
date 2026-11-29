import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import {
  inviteDeps,
  MeetingNotFoundError,
  sendMeetingInvite,
} from '@/features/schedule-meeting/api/send-invite.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** 초대 보내기·다시 보내기. 이미 일정이 있으면 Google을 다시 부르지 않고 그 값을 돌려준다. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const { id } = await params;
  try {
    return Response.json({ calendar: await sendMeetingInvite(adminDb(), inviteDeps(req), id) });
  } catch (e) {
    if (e instanceof MeetingNotFoundError) return fail(404, '회의를 찾을 수 없습니다');
    console.error('Calendar 초대 실패', id, e instanceof Error ? e.name : 'unknown');
    return fail(500, '초대를 보내지 못했습니다');
  }
}
