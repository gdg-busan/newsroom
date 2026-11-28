import type { Firestore } from 'firebase-admin/firestore';
import { type EventStage, type PostStatus, postSchema } from '@/entities/post';
import { nowSeoulIso } from '@/shared/lib/date';

const DISPATCH_URL =
  'https://api.github.com/repos/gdg-busan/newsroom/actions/workflows/generate.yml/dispatches';

export class GenerationConflictError extends Error {}
export class GenerationTargetError extends Error {}
export class GenerationDispatchError extends Error {}

type Input = { eventId: string; stage: EventStage; postId?: string; operatorMemo?: string };
type Deps = { db: Firestore; token: string };

/**
 * 글을 `generating`으로 만들거나 바꾸고 GitHub Actions 작업을 시작한다. 기존 `content`는 지우지 않는다.
 * 시작하지 못하면 이전 상태로 되돌리고 `error`를 남긴다.
 */
export async function requestGeneration(
  { eventId, stage, postId, operatorMemo }: Input,
  { db, token }: Deps,
): Promise<{ postId: string }> {
  const ref = postId ? db.doc(`posts/${postId}`) : db.collection('posts').doc();
  const previous = await db.runTransaction(async (tx): Promise<PostStatus | null> => {
    const snap = await tx.get(ref);
    if (!snap.exists) {
      const { id: _id, ...fields } = postSchema.parse({
        id: ref.id,
        kind: 'event',
        eventId,
        stage,
        status: 'generating',
        scheduledAt: null,
        createdAt: nowSeoulIso(),
        usedFields: [],
        content: null,
        sources: [],
        issues: [],
        publishedUrls: {},
        operatorMemo: operatorMemo ?? '',
        error: null,
      });
      tx.set(ref, fields);
      return null;
    }
    const data = snap.data() ?? {};
    if (data.kind !== 'event' || data.eventId !== eventId || data.stage !== stage) {
      throw new GenerationTargetError();
    }
    if (data.status === 'generating') throw new GenerationConflictError();
    tx.update(ref, {
      status: 'generating',
      error: null,
      ...(operatorMemo !== undefined && { operatorMemo }),
    });
    return data.status as PostStatus;
  });

  try {
    const res = await fetch(DISPATCH_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      },
      body: JSON.stringify({ ref: 'main', inputs: { postId: ref.id } }),
    });
    if (!res.ok) throw new Error(`dispatch ${res.status}`);
  } catch {
    await ref.update({ status: previous ?? 'failed', error: '초안 작업을 시작하지 못했습니다' });
    throw new GenerationDispatchError();
  }
  return { postId: ref.id };
}
