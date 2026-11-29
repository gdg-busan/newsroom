import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { googleOAuthClient } from '@/shared/config/env.server';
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
  // 환경 변수가 없으면(미리보기 등) 초대를 보낼 수 없으니 연결 안 됨으로 보인다.
  const conn = googleOAuthClient() ? await readGoogleConnection(adminDb()) : null;
  return Response.json(toGoogleStatus(conn), {
    headers: { 'Cache-Control': 'no-store' },
  });
}
