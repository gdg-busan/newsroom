import { DEFAULT_BANNED_PHRASES, runChecks } from './checks';
import { isValidPostUrl } from './post-url';
import { type Post, type PostContent, REVISION_LOG_MAX, type RevisionLogEntry } from './schema';

export type PostAction =
  | { type: 'approve'; scheduledAt: string; publishMode: 'manual' | 'auto' }
  | { type: 'unapprove' }
  | { type: 'reject' }
  | { type: 'markPosted'; urls: { instagram?: string; threads?: string } }
  | { type: 'edit'; content: PostContent; issues: string[] }
  | {
      type: 'revise';
      content: PostContent;
      issues: string[];
      previousContent: PostContent;
      log: RevisionLogEntry;
    }
  | { type: 'undoRevision'; bannedPhrases?: string[] }
  | { type: 'retryPublish' }
  | { type: 'switchToManual' };

export class TransitionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransitionError';
  }
}

type Channel = Post['publish']['instagram'];

/**
 * 내용이 바뀌었을 때 채널 상태. Meta에 닿지 않은 것이 확실한 채널(`pending`, 또는 컨테이너·미디어 id 없는 실패)만 비운다.
 * 닿았을 수 있는 채널은 지우면 이미 올라간 게시물을 모른 채 다시 올리게 되므로 남기고 `stale`로 표시한다.
 * 게시 작업이 `stale` 채널을 확인해 예전 내용을 올리지 않는다. 게시된 채널은 그대로 둔다.
 */
const markChannel = (c: Channel): Channel => {
  if (!c || c.state === 'published') return c;
  if (c.state === 'pending' || (c.state === 'failed' && !c.containerId && !c.mediaId)) return null;
  return { ...c, stale: true };
};
const dropUnpublished = (publish: Post['publish']): Post['publish'] => ({
  ...publish,
  instagram: markChannel(publish.instagram),
  threads: markChannel(publish.threads),
});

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
        publish: dropUnpublished(post.publish),
        // 직접 고친 뒤에 되돌리면 그 수정이 사라지므로 되돌릴 내용을 비운다.
        previousContent: null,
      };
    case 'revise':
      if (status === 'posted' || status === 'generating')
        throw new TransitionError('게시 완료됐거나 만드는 중인 글은 고칠 수 없습니다');
      return {
        ...post,
        status: 'draft',
        publishMode: null,
        content: action.content,
        issues: action.issues,
        publish: dropUnpublished(post.publish),
        previousContent: action.previousContent,
        revisionLog: [...post.revisionLog, action.log].slice(-REVISION_LOG_MAX),
      };
    case 'retryPublish':
      if (status !== 'failed' || post.publishMode !== 'auto')
        throw new TransitionError('자동 발행에 실패한 글만 다시 시도할 수 있습니다');
      // 채널별 상태(`publish`)는 그대로 둔다. 성공한 채널은 건너뛰고 실패한 채널은 저장된 컨테이너부터 잇는다.
      return { ...post, status: 'approved', error: null };
    case 'switchToManual':
      if (status !== 'approved' && !(status === 'failed' && post.publishMode === 'auto'))
        throw new TransitionError(
          '승인한 글이나 자동 발행에 실패한 글만 직접 올리기로 바꿀 수 있습니다',
        );
      return { ...post, status: 'approved', publishMode: 'manual', error: null };
    case 'undoRevision': {
      if (status === 'posted' || status === 'generating')
        throw new TransitionError('게시 완료됐거나 만드는 중인 글은 고칠 수 없습니다');
      if (!post.previousContent) throw new TransitionError('되돌릴 이전 내용이 없습니다');
      const ctx = post.checkContext ?? { info: {}, sources: post.sources, material: '' };
      return {
        ...post,
        status: 'draft',
        publishMode: null,
        content: post.previousContent,
        previousContent: null,
        publish: dropUnpublished(post.publish),
        issues: runChecks(post.previousContent, {
          ...ctx,
          operatorMemo: post.operatorMemo,
          bannedPhrases: action.bannedPhrases ?? DEFAULT_BANNED_PHRASES,
        }),
      };
    }
  }
}
