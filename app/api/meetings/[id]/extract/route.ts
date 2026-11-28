import { blockSchema } from '@/entities/meeting';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { extractMeeting } from '@/features/extract-meeting/api/extract-meeting.server';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { seoulDate } from '@/shared/lib/date';
import { adminDb } from '@/shared/lib/firebase/admin.server';

export const maxDuration = 300;

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const { id } = await params;
  try {
    const db = adminDb();
    const meeting = await db.doc(`meetings/${id}`).get();
    if (!meeting.exists) return fail(404, '회의를 찾을 수 없습니다');
    const snap = await db.collection(`meetings/${id}/blocks`).orderBy('order').get();
    const blocks = snap.docs.map((d) => blockSchema.parse({ ...d.data(), id: d.id }));
    const attendees = ((meeting.data()?.attendees ?? []) as string[]).map((email) => ({
      email,
      name: email.split('@')[0],
    }));
    const out = await extractMeeting(defaultClaudeCaller(), {
      blocks,
      attendees,
      today: seoulDate(new Date().toISOString()),
    });
    return Response.json(out);
  } catch (e) {
    if (e instanceof BudgetExceededError) {
      return fail(429, '이번 달 Claude 사용 한도에 도달했습니다');
    }
    if (
      e instanceof ClaudeRefusalError ||
      e instanceof ClaudeFormatError ||
      e instanceof ClaudeContinuationLimitError
    ) {
      return fail(502, '회의를 정리하지 못했습니다. 잠시 후 다시 시도해 주세요');
    }
    console.error('회의 정리 실패', e instanceof Error ? e.name : 'unknown');
    return fail(500, '회의를 정리하지 못했습니다');
  }
}
