import type { Firestore } from 'firebase-admin/firestore';
import {
  type Post,
  type PostContent,
  postSchema,
  type RevisionScope,
  TransitionError,
  transition,
} from '@/entities/post';
import { nowSeoulIso } from '@/shared/lib/date';

export class ReviseError extends Error {
  constructor(
    readonly status: 400 | 404 | 409,
    message: string,
  ) {
    super(message);
  }
}

export const STALE_MESSAGE = '다른 사람이 글을 고쳤습니다. 새로고침 후 다시 시도해 주세요';

/** 고칠 수 있는 글을 읽는다. 없으면 404, 고칠 수 없는 상태면 409, 범위가 글과 맞지 않으면 400. */
export async function loadPostForRevision(
  db: Firestore,
  id: string,
  scope: RevisionScope,
): Promise<Post> {
  const snap = await db.doc(`posts/${id}`).get();
  if (!snap.exists) throw new ReviseError(404, '글을 찾을 수 없습니다');
  const post = postSchema.parse({ ...snap.data(), id });
  if (post.status === 'generating' || post.status === 'posted')
    throw new ReviseError(409, '게시 완료됐거나 만드는 중인 글은 고칠 수 없습니다');
  if (!post.content) throw new ReviseError(409, '아직 내용이 없는 글입니다');
  if (scope.kind === 'slide' && scope.index >= post.content.instagram.slides.length)
    throw new ReviseError(400, '고를 수 없는 카드입니다');
  return post;
}

/**
 * 읽은 글(`seen.updatedAt`)이 그대로일 때만 고친 내용을 저장한다.
 * Claude를 부르는 동안 다른 사람이 고쳤으면 409다. 저장한 글을 돌려준다.
 */
export async function saveRevision(
  db: Firestore,
  seen: Post,
  input: {
    content: PostContent;
    issues: string[];
    checkContext: NonNullable<Post['checkContext']>;
    scope: RevisionScope;
    instruction: string;
    by: string;
  },
): Promise<Post> {
  const ref = db.doc(`posts/${seen.id}`);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists) throw new ReviseError(404, '글을 찾을 수 없습니다');
    const fresh = postSchema.parse({ ...snap.data(), id: seen.id });
    if (fresh.updatedAt !== seen.updatedAt) throw new ReviseError(409, STALE_MESSAGE);
    let next: Post;
    try {
      next = transition(fresh, {
        type: 'revise',
        content: input.content,
        issues: input.issues,
        previousContent: fresh.content as PostContent,
        log: {
          at: nowSeoulIso(),
          by: input.by,
          scope: input.scope,
          instruction: input.instruction,
        },
      });
    } catch (e) {
      if (e instanceof TransitionError) throw new ReviseError(409, e.message);
      throw e;
    }
    const saved = { ...next, checkContext: input.checkContext, updatedAt: nowSeoulIso() };
    const { id: _id, ...fields } = saved;
    tx.update(ref, fields);
    return saved;
  });
}
