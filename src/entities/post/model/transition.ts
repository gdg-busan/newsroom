import { isValidPostUrl } from './post-url';
import type { Post, PostContent } from './schema';

export type PostAction =
  | { type: 'approve'; scheduledAt: string; publishMode: 'manual' | 'auto' }
  | { type: 'unapprove' }
  | { type: 'reject' }
  | { type: 'markPosted'; urls: { instagram?: string; threads?: string } }
  | { type: 'edit'; content: PostContent; issues: string[] };

export class TransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransitionError';
  }
}

/** 허용된 전이만 새 글을 돌려주고, 아니면 `TransitionError`를 던진다. */
export function transition(post: Post, action: PostAction): Post {
  const { status } = post;
  switch (action.type) {
    case 'approve':
      if (status !== 'draft' && status !== 'needsRecheck')
        throw new TransitionError('초안이나 재확인 필요 글만 승인할 수 있습니다');
      if (post.issues.length > 0)
        throw new TransitionError('검사 결과의 문제를 고친 뒤 승인할 수 있습니다');
      return {
        ...post,
        status: 'approved',
        scheduledAt: action.scheduledAt,
        publishMode: action.publishMode,
      };
    case 'unapprove':
      if (status !== 'approved') throw new TransitionError('승인한 글만 승인을 취소할 수 있습니다');
      return { ...post, status: 'draft', publishMode: null };
    case 'reject':
      if (status === 'posted' || status === 'generating')
        throw new TransitionError('게시 완료됐거나 만드는 중인 글은 반려할 수 없습니다');
      return { ...post, status: 'rejected' };
    case 'markPosted': {
      if (status !== 'approved')
        throw new TransitionError('승인한 글만 게시 완료로 기록할 수 있습니다');
      const entries = Object.entries(action.urls)
        .map(([c, u]) => [c, u?.trim()])
        .filter(([, u]) => u) as ['instagram' | 'threads', string][];
      if (entries.length === 0) throw new TransitionError('게시물 주소를 하나 이상 입력해 주세요');
      for (const [channel, url] of entries) {
        if (!isValidPostUrl(channel, url))
          throw new TransitionError(
            `${channel === 'instagram' ? '인스타그램' : '스레드'} 게시물 주소가 올바르지 않습니다`,
          );
      }
      return { ...post, status: 'posted', publishedUrls: Object.fromEntries(entries) };
    }
    case 'edit':
      if (status === 'posted' || status === 'generating')
        throw new TransitionError('게시 완료됐거나 만드는 중인 글은 고칠 수 없습니다');
      return {
        ...post,
        status: 'draft',
        publishMode: null,
        content: action.content,
        issues: action.issues,
      };
  }
}
