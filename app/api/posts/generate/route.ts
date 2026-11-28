import { z } from 'zod';
import { EVENT_STAGES, isMemoKind, STANDALONE_KINDS } from '@/entities/post';
import { effectiveLimits } from '@/entities/settings';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import {
  GenerationConflictError,
  GenerationDispatchError,
  GenerationTargetError,
  requestGeneration,
  requestStandalonePost,
} from '@/features/generate-post/api/request-generation.server';
import { githubDispatchToken } from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

/** 메모·추가 지시 한도는 요청 시점의 설정 값이다. 입력 폼도 같은 값을 읽는다. */
const bodySchema = ({
  memoMaxChars,
  reviseInstructionMaxChars,
}: ReturnType<typeof effectiveLimits>) => {
  const instruction = z.string().max(reviseInstructionMaxChars).optional();
  return z.union([
    z.strictObject({
      eventId: z.string().min(1),
      stage: z.enum(EVENT_STAGES),
      postId: z
        .string()
        .regex(/^[A-Za-z0-9_-]{1,64}$/)
        .optional(),
      operatorMemo: z.string().max(memoMaxChars).optional(),
      instruction,
    }),
    z
      .strictObject({
        kind: z.enum(STANDALONE_KINDS),
        memo: z.string().max(memoMaxChars).optional(),
        instruction,
        desiredAt: z.iso.datetime({ offset: true }).optional(),
      })
      // 메모 글은 메모가 재료이므로 비어 있으면 만들지 않는다. 기술 소식은 메모를 받지 않는다.
      .refine((b) => (isMemoKind(b.kind) ? !!b.memo?.trim() : b.memo === undefined)),
  ]);
};

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request) {
  try {
    await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const db = adminDb();
  try {
    const limits = effectiveLimits((await db.doc('config/settings').get()).data());
    const body = bodySchema(limits).safeParse(await req.json().catch(() => null));
    if (!body.success) return fail(400, '요청이 올바르지 않습니다');

    const deps = { db, token: githubDispatchToken() };
    const out =
      'kind' in body.data
        ? await requestStandalonePost(body.data, deps)
        : await requestGeneration(body.data, deps);
    return Response.json(out, { status: 202 });
  } catch (e) {
    if (e instanceof GenerationConflictError) return fail(409, '이미 초안을 만드는 중입니다');
    if (e instanceof GenerationTargetError) return fail(404, '행사나 글을 찾을 수 없습니다');
    if (e instanceof GenerationDispatchError) return fail(502, '초안 작업을 시작하지 못했습니다');
    console.error('초안 요청 실패', e instanceof Error ? e.name : 'unknown');
    return fail(500, '초안 작업을 시작하지 못했습니다');
  }
}
