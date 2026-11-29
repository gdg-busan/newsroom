import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { deleteMeeting } from '@/features/schedule-meeting/api/delete-meeting.server';
import { googleOAuthClient } from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const fail = (status: number, error: string) => Response.json({ error }, { status });

const BLOCKED = {
  notConnected:
    'Google Calendar가 연결되지 않아 캘린더 일정을 취소할 수 없습니다. 회의를 삭제하지 않았습니다.',
  reauth:
    'Google Calendar 연결이 끊겨 캘린더 일정을 취소할 수 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.',
  error: '캘린더 일정을 취소하지 못해 회의를 삭제하지 않았습니다. 잠시 뒤 다시 시도해 주세요.',
} as const;

/** 회의 삭제. Calendar 일정이 있으면 먼저 취소하고, 취소하지 못하면 409로 지우지 않는다. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const { id } = await params;
  try {
    const out = await deleteMeeting(adminDb(), { fetch, client: googleOAuthClient() }, id);
    if (out === 'notFound') return fail(404, '회의를 찾을 수 없습니다');
    if (out === 'deleted') return Response.json({ deleted: true });
    return Response.json({ error: BLOCKED[out.blocked], reason: out.blocked }, { status: 409 });
  } catch (e) {
    console.error('회의 삭제 실패', id, e instanceof Error ? e.name : 'unknown');
    return fail(500, '회의를 삭제하지 못했습니다. 다시 시도해 주세요.');
  }
}
