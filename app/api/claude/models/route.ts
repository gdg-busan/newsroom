import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { createAnthropic } from '@/shared/lib/claude/client.server';
import { listModels } from '@/shared/lib/claude/models.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

// 설정 「Claude 모델」의 선택지. 저장 목록이 24시간보다 오래됐으면 Models API로 새로 받는다.
export async function GET(req: Request) {
  try {
    await verifyOperator(req);
  } catch (e) {
    const [status, error] =
      e instanceof OperatorError ? [e.status, e.message] : [401, '로그인이 필요합니다'];
    return Response.json({ error }, { status });
  }
  try {
    const list = await listModels({ anthropic: createAnthropic(), db: adminDb(), now: new Date() });
    return Response.json(list, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('Claude 모델 목록 조회 실패', { error: (e as Error).name });
    return Response.json({ error: '모델 목록을 불러오지 못했습니다' }, { status: 500 });
  }
}
