import {
  type Post,
  type PostAction,
  type PostContent,
  runChecks,
  transition,
  updatePost,
} from '@/entities/post';

const patchOf = (p: Post) => ({
  status: p.status,
  scheduledAt: p.scheduledAt,
  publishMode: p.publishMode,
  publishedUrls: p.publishedUrls,
  content: p.content,
  issues: p.issues,
});

/** 전이 규칙을 지키는 변경만 저장한다. 허용되지 않으면 `TransitionError`. */
export async function applyPostAction(post: Post, action: PostAction): Promise<void> {
  await updatePost(post.id, patchOf(transition(post, action)));
}

/** 고친 글을 현재 메모와 금지 표현으로 다시 검사해 초안으로 저장한다. */
export async function savePostEdit(
  post: Post,
  input: { content: PostContent; operatorMemo: string; bannedPhrases: string[] },
): Promise<void> {
  const ctx = post.checkContext ?? { info: {}, sources: post.sources, material: '' };
  const issues = runChecks(input.content, {
    ...ctx,
    operatorMemo: input.operatorMemo,
    bannedPhrases: input.bannedPhrases,
  });
  const next = transition(post, { type: 'edit', content: input.content, issues });
  await updatePost(post.id, { ...patchOf(next), operatorMemo: input.operatorMemo });
}
