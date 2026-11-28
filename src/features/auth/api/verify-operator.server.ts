import { adminAuth, adminDb } from '@/shared/lib/firebase/admin.server';

export class OperatorError extends Error {
  constructor(
    readonly status: 401 | 403,
    message: string,
  ) {
    super(message);
  }
}

type Deps = {
  verifyIdToken: (token: string) => Promise<{ email?: string; email_verified?: boolean }>;
  readAllowlist: () => Promise<string[]>;
};

const defaultDeps: Deps = {
  verifyIdToken: (token) => adminAuth().verifyIdToken(token),
  readAllowlist: async () => (await adminDb().doc('config/settings').get()).data()?.allowlist ?? [],
};

/** `Authorization: Bearer <ID 토큰>`을 검증하고 허용 목록에 있는 운영진 이메일을 돌려준다. */
export async function verifyOperator(req: Request, deps: Deps = defaultDeps) {
  const token = req.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) throw new OperatorError(401, '로그인이 필요합니다');
  const decoded = await deps.verifyIdToken(token).catch(() => {
    throw new OperatorError(401, '로그인이 만료되었거나 올바르지 않습니다');
  });
  if (!decoded.email || decoded.email_verified !== true) {
    throw new OperatorError(403, '운영진 계정이 아닙니다');
  }
  if (!(await deps.readAllowlist()).includes(decoded.email)) {
    throw new OperatorError(403, '운영진 계정이 아닙니다');
  }
  return { email: decoded.email };
}
