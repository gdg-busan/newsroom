import {
  DEFAULT_BANNED_PHRASES,
  type Post,
  type PostAction,
  type PostContent,
  runChecks,
  transition,
  updatePostIfUnchanged,
} from '@/entities/post';

/** 동작이 바꾸는 필드만 고른다. 나머지(글 내용 등)는 다른 사람이 고쳤을 수 있으므로 건드리지 않는다. */
const FIELDS = {
  approve: ['status', 'scheduledAt', 'publishMode'],
  unapprove: ['status', 'publishMode'],
  reject: ['status'],
  markPosted: ['status', 'publishedUrls'],
  edit: ['status', 'publishMode', 'content', 'issues', 'previousContent', 'publish'],
  revise: [
    'status',
    'publishMode',
    'content',
    'issues',
    'previousContent',
    'revisionLog',
    'checkContext',
    'publish',
  ],
  undoRevision: ['status', 'publishMode', 'content', 'issues', 'previousContent', 'publish'],
  retryPublish: ['status', 'error'],
  switchToManual: ['status', 'publishMode', 'error'],
} as const satisfies Record<PostAction['type'], (keyof Post)[]>;

const pick = (next: Post, type: PostAction['type']) =>
  Object.fromEntries(FIELDS[type].map((k) => [k, next[k]]));

/**
 * 사용자가 본 글(`post.updatedAt`)이 그대로일 때만 저장한다. 전이는 최신 글에 적용한다.
 * 허용되지 않으면 `TransitionError`, 그사이 바뀌었으면 `StalePostError`.
 */
export async function applyPostAction(post: Post, action: PostAction): Promise<void> {
  await updatePostIfUnchanged(post.id, post.updatedAt, (fresh) =>
    pick(transition(fresh, action), action.type),
  );
}

/** 고친 글을 현재 메모와 금지 표현으로 다시 검사해 초안으로 저장한다. 금지 표현이 비어 있으면 생성과 같이 기본 목록을 쓴다. */
export async function savePostEdit(
  post: Post,
  input: { content: PostContent; operatorMemo: string; bannedPhrases: string[] },
): Promise<void> {
  await updatePostIfUnchanged(post.id, post.updatedAt, (fresh) => {
    const ctx = fresh.checkContext ?? { info: {}, sources: fresh.sources, material: '' };
    const issues = runChecks(input.content, {
      ...ctx,
      operatorMemo: input.operatorMemo,
      bannedPhrases: input.bannedPhrases.length ? input.bannedPhrases : DEFAULT_BANNED_PHRASES,
    });
    const next = transition(fresh, { type: 'edit', content: input.content, issues });
    return { ...pick(next, 'edit'), operatorMemo: input.operatorMemo };
  });
}
