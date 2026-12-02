import { z } from 'zod';
import { EVENT_STAGES, isMemoKind, NEWS_TOPIC_MAX, STANDALONE_KINDS } from '@/entities/post';
import { effectiveLimits } from '@/entities/settings';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import {
  GenerationBlockedError,
  GenerationConflictError,
  GenerationDispatchError,
  GenerationExistsError,
  GenerationTargetError,
  regenerateStandalonePost,
  requestGeneration,
  requestStandalonePost,
} from '@/features/generate-post/api/request-generation.server';
import { githubDispatchToken } from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

const POST_ID = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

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
      /** 카운트다운의 D-값. 카운트다운이 아니면 받지 않는다(`markGenerating`이 확인한다). */
      day: z.number().int().min(1).max(60).optional(),
      postId: POST_ID.optional(),
      /** 「지금 만들기」: 글이 있으면 다시 만들지 않고 409. */
      onlyIfMissing: z.boolean().optional(),
      /** 새 글의 예약 시각(자동 일정의 예정일 게시 시각). 이미 있는 글은 옮기지 않는다. */
      scheduledAt: z.iso.datetime({ offset: true }).optional(),
      operatorMemo: z.string().max(memoMaxChars).optional(),
      instruction,
    }),
    z
      .strictObject({
        kind: z.enum(STANDALONE_KINDS),
        memo: z.string().max(memoMaxChars).optional(),
        instruction,
        desiredAt: z.iso.datetime({ offset: true }).optional(),
        topic: z
          .string()
          .trim()
          .max(NEWS_TOPIC_MAX)
          .optional()
          .transform((t) => t || undefined),
      })
      // 메모 글은 메모가 재료이므로 비어 있으면 만들지 않는다. 기술 소식은 메모를 받지 않는다.
      .refine((b) => (isMemoKind(b.kind) ? !!b.memo?.trim() : b.memo === undefined))
      // 주제는 기술 소식만 받는다.
      .refine((b) => b.kind === 'news' || b.topic === undefined),
    // 일반 글 「처음부터 다시 만들기」. 재료(메모·지시·주제)는 글 문서의 값을 그대로 쓴다.
    z.strictObject({ postId: POST_ID }),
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
    const b = body.data;
    const out =
      'kind' in b
        ? await requestStandalonePost(b, deps)
        : 'eventId' in b
          ? await requestGeneration(b, deps)
          : await regenerateStandalonePost(b.postId, deps);
    return Response.json(out, { status: 202 });
  } catch (e) {
    if (e instanceof GenerationExistsError) return fail(409, '이 단계 글이 이미 있습니다');
    if (e instanceof GenerationConflictError) return fail(409, '이미 초안을 만드는 중입니다');
    if (e instanceof GenerationBlockedError) return fail(409, e.message);
    if (e instanceof GenerationTargetError) return fail(404, '행사나 글을 찾을 수 없습니다');
    if (e instanceof GenerationDispatchError) return fail(502, '초안 작업을 시작하지 못했습니다');
    console.error('초안 요청 실패', e instanceof Error ? e.name : 'unknown');
    return fail(500, '초안 작업을 시작하지 못했습니다');
  }
}
