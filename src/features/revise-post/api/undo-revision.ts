import { type Post, transition, updatePostIfUnchanged } from '@/entities/post';

/**
 * 사용자가 본 글(`post.updatedAt`)이 그대로일 때만 AI 수정 직전 내용으로 되돌린다.
 * 되돌릴 내용이 없으면 `TransitionError`, 그사이 바뀌었으면 `StalePostError`.
 */
export async function undoRevision(post: Post, bannedPhrases: string[] = []): Promise<void> {
  await updatePostIfUnchanged(post.id, post.updatedAt, (fresh) => {
    const next = transition(fresh, {
      type: 'undoRevision',
      bannedPhrases: bannedPhrases.length ? bannedPhrases : undefined,
    });
    return {
      status: next.status,
      publishMode: next.publishMode,
      content: next.content,
      issues: next.issues,
      previousContent: next.previousContent,
      publish: next.publish,
    };
  });
}
