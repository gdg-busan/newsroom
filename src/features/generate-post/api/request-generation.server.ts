import type { Firestore } from 'firebase-admin/firestore';
import { type EventStage, isStaleGeneration, type PostStatus, postSchema } from '@/entities/post';
import { nowSeoulIso } from '@/shared/lib/date';

const DISPATCH_URL =
  'https://api.github.com/repos/gdg-busan/newsroom/actions/workflows/generate.yml/dispatches';

export class GenerationConflictError extends Error {}
/** 행사가 없거나 `postId`가 그 행사·단계의 글이 아니다. */
export class GenerationTargetError extends Error {}
export class GenerationDispatchError extends Error {}

type Input = { eventId: string; stage: EventStage; postId?: string; operatorMemo?: string };
type Deps = { db: Firestore; token: string; signal?: AbortSignal };

/**
 * 글을 `generating`으로 만들거나 바꾼다. 기존 `content`는 지우지 않는다.
 * 돌려주는 `previous`는 시작하지 못했을 때 되돌릴 상태다(새 글·멈춘 작업이면 `null`).
 */
export async function markGenerating(
  { eventId, stage, postId, operatorMemo }: Input,
  db: Firestore,
) {
  // 행사·단계마다 글은 하나다. ID를 고정해 두 운영진이 동시에 눌러도 중복이 생기지 않는다.
  const id = `${eventId}__${stage}`;
  if (postId !== undefined && postId !== id) throw new GenerationTargetError();
  const ref = db.doc(`posts/${id}`);
  const startedAt = nowSeoulIso();
  const previous = await db.runTransaction(async (tx): Promise<PostStatus | null> => {
    // 행사 삭제가 이 사이에 끝나면 행사 없는 글이 남으므로 트랜잭션 안에서 확인한다.
    if (!(await tx.get(db.doc(`events/${eventId}`))).exists) throw new GenerationTargetError();
    const snap = await tx.get(ref);
    if (!snap.exists) {
      const { id: _id, ...fields } = postSchema.parse({
        id,
        kind: 'event',
        eventId,
        stage,
        status: 'generating',
        scheduledAt: null,
        createdAt: startedAt,
        usedFields: [],
        content: null,
        sources: [],
        issues: [],
        publishedUrls: {},
        operatorMemo: operatorMemo ?? '',
        error: null,
        generationStartedAt: startedAt,
        updatedAt: startedAt,
      });
      tx.set(ref, fields);
      return null;
    }
    const data = snap.data() ?? {};
    if (data.kind !== 'event' || data.eventId !== eventId || data.stage !== stage) {
      throw new GenerationTargetError();
    }
    const stale = isStaleGeneration({
      status: data.status,
      generationStartedAt: data.generationStartedAt ?? null,
    });
    if (data.status === 'generating' && !stale) throw new GenerationConflictError();
    tx.update(ref, {
      status: 'generating',
      error: null,
      generationStartedAt: startedAt,
      updatedAt: startedAt,
      ...(operatorMemo !== undefined && { operatorMemo }),
    });
    // 멈춘 작업이던 글은 되돌릴 이전 상태가 없으므로 실패로 둔다.
    return stale ? null : (data.status as PostStatus);
  });
  return { id, ref, previous };
}

/**
 * 글을 `generating`으로 만들고 GitHub Actions 작업을 시작한다.
 * 시작하지 못하면 이전 상태로 되돌리고 `error`를 남긴다.
 */
export async function requestGeneration(
  input: Input,
  { db, token, signal }: Deps,
): Promise<{ postId: string }> {
  const { id, ref, previous } = await markGenerating(input, db);
  try {
    const res = await fetch(DISPATCH_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main', inputs: { postId: id } }),
      signal,
    });
    if (!res.ok) throw new Error(`dispatch ${res.status}`);
  } catch {
    // 복구 쓰기가 실패해도 멈춘 작업 규칙이 풀어 준다.
    await ref
      .update({
        status: previous ?? 'failed',
        error: '초안 작업을 시작하지 못했습니다',
        generationStartedAt: null,
        updatedAt: nowSeoulIso(),
      })
      .catch(() => {});
    throw new GenerationDispatchError();
  }
  return { postId: id };
}
