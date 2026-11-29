import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { readGoogleConnection, toGoogleStatus } from '@/shared/lib/google/tokens.server';

// 조회만 한다. 연결은 개발 담당이 연결 스크립트로 한다. 토큰은 어떤 응답에도 담지 않는다.
export async function GET(req: Request) {
  try {
    await verifyOperator(req);
  } catch (e) {
    const [status, error] =
      e instanceof OperatorError ? [e.status, e.message] : [401, '로그인이 필요합니다'];
    return Response.json({ error }, { status });
  }
  return Response.json(toGoogleStatus(await readGoogleConnection(adminDb())), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
