import { z } from 'zod';
import { EVENT_STAGES } from '@/entities/post';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import {
  GenerationConflictError,
  GenerationDispatchError,
  GenerationTargetError,
  requestGeneration,
} from '@/features/generate-post/api/request-generation.server';
import { serverEnv } from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const bodySchema = z.object({
  eventId: z.string().min(1),
  stage: z.enum(EVENT_STAGES),
  postId: z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .optional(),
  operatorMemo: z.string().max(2000).optional(),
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

  try {
    const token = serverEnv().GITHUB_DISPATCH_TOKEN;
    if (!token) throw new Error('GITHUB_DISPATCH_TOKEN이 없습니다');
    const out = await requestGeneration(body.data, { db: adminDb(), token });
    return Response.json(out, { status: 202 });
  } catch (e) {
    if (e instanceof GenerationConflictError) return fail(409, '이미 초안을 만드는 중입니다');
    if (e instanceof GenerationTargetError) return fail(400, '요청이 올바르지 않습니다');
    if (e instanceof GenerationDispatchError) return fail(502, '초안 작업을 시작하지 못했습니다');
    console.error('초안 요청 실패', e instanceof Error ? e.name : 'unknown');
    return fail(500, '초안 작업을 시작하지 못했습니다');
  }
}
