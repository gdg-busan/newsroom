import { z } from 'zod';
import { eventSchema } from '@/entities/event';
import { DEFAULT_MAX_EMOJI, revisionScopeSchema } from '@/entities/post';
import { OperatorError, verifyOperator } from '@/features/auth/api/verify-operator.server';
import { loadGenerationContext } from '@/features/generate-post/api/load-context.server';
import { buildEventMaterial } from '@/features/generate-post/model/material';
import {
  loadPostForRevision,
  ReviseError,
  saveRevision,
} from '@/features/revise-post/api/persist-revision.server';
import { revisePost } from '@/features/revise-post/api/revise-post.server';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
} from '@/shared/lib/claude/client.server';
import { defaultClaudeCaller } from '@/shared/lib/claude/usage-repo.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';

export const maxDuration = 300;

const bodySchema = z.object({
  scope: revisionScopeSchema,
  instruction: z.string().trim().min(1),
});

const fail = (status: number, error: string) => Response.json({ error }, { status });

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  let operator: { email: string };
  try {
    operator = await verifyOperator(req);
  } catch (e) {
    if (e instanceof OperatorError) return fail(e.status, e.message);
    return fail(401, '로그인이 필요합니다');
  }

  const body = bodySchema.safeParse(await req.json().catch(() => null));
  if (!body.success) return fail(400, '요청이 올바르지 않습니다');
  const { scope, instruction } = body.data;
  const { id } = await params;
  const db = adminDb();

  try {
    const { limits, styleSamples, bannedPhrases } = await loadGenerationContext(db);
    if (instruction.length > limits.reviseInstructionMaxChars) {
      return fail(400, '요청이 올바르지 않습니다');
    }
    const post = await loadPostForRevision(db, id, scope);
    // 행사 글은 지금 행사 정보로 재료를 새로 만들고, 소식 글은 만들 때 쓴 재료를 다시 쓴다.
    let checkContext = post.checkContext ?? {
      info: {},
      sources: post.sources,
      material: '',
      maxEmoji: DEFAULT_MAX_EMOJI,
    };
    if (post.kind === 'event' && post.eventId && post.stage) {
      const eventSnap = await db.doc(`events/${post.eventId}`).get();
      if (!eventSnap.exists) return fail(404, '행사를 찾을 수 없습니다');
      const { material, info, allowedUrls } = buildEventMaterial(
        eventSchema.parse({ ...eventSnap.data(), id: eventSnap.id }),
        post.stage,
        post.countdownDay,
      );
      // 이모지 한도는 만들 때 정한 값을 그대로 쓴다.
      checkContext = {
        info,
        sources: post.sources,
        material,
        allowedUrls,
        maxEmoji: checkContext.maxEmoji,
      };
    }
    const { content, issues } = await revisePost(defaultClaudeCaller(), {
      post,
      scope,
      instruction,
      material: checkContext,
      styleSamples,
      bannedPhrases,
    });
    const saved = await saveRevision(db, post, {
      content,
      issues,
      checkContext,
      scope,
      instruction,
      by: operator.email,
    });
    return Response.json({ post: saved });
  } catch (e) {
    if (e instanceof ReviseError) return fail(e.status, e.message);
    if (e instanceof BudgetExceededError) {
      return fail(429, '이번 달 Claude 사용 한도에 도달했습니다');
    }
    if (e instanceof ClaudeRefusalError) {
      return fail(502, 'Claude가 이 요청을 처리하지 않았습니다. 지시를 바꿔 다시 시도해 주세요');
    }
    if (e instanceof ClaudeFormatError || e instanceof ClaudeContinuationLimitError) {
      return fail(502, 'Claude 응답 형식이 맞지 않았습니다. 다시 시도해 주세요');
    }
    // 글 내용과 지시는 로그에 남기지 않는다.
    console.error('AI 수정 요청 실패', e instanceof Error ? e.name : 'unknown');
    return fail(500, '수정하지 못했습니다. 다시 시도해 주세요');
  }
}
