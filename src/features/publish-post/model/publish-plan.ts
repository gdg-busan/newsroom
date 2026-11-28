import { type Post, TransitionError, transition } from '@/entities/post';
import { META_PLATFORM_LABELS, META_PLATFORMS, type MetaPlatform } from '@/shared/lib/meta';

/** 한 번 잡으면 이 시간 동안 다른 실행이 같은 글을 잡지 않는다. 게시 작업 제한 시간(25분)보다 길다. */
export const PUBLISH_LOCK_MS = 30 * 60 * 1000;

export type ChannelStates = Pick<Post['publish'], 'instagram' | 'threads'>;

/** 아직 `published`가 아닌 채널. */
export function planChannels(post: Post): MetaPlatform[] {
  return META_PLATFORMS.filter((c) => post.publish[c]?.state !== 'published');
}

const isAutoApproved = (post: Post) => post.status === 'approved' && post.publishMode === 'auto';

/**
 * 예약 시각이 지난 자동 발행 승인 글. 두 채널을 다 올렸는데 마무리 전에 멈춘 글도 고른다
 * (`planChannels`가 비어 Graph를 부르지 않고 마무리만 한다).
 */
export function duePosts(posts: Post[], now: Date): Post[] {
  return posts.filter(
    (p) =>
      isAutoApproved(p) && p.scheduledAt !== null && Date.parse(p.scheduledAt) <= now.getTime(),
  );
}

/** 트랜잭션 안에서 최신 글로 판단한다. 잠금이 없거나 지났고 아직 대상이면 잡을 수 있다. */
export function claimable(post: Post, now: Date): boolean {
  const lock = post.publish.lockedUntil;
  return duePosts([post], now).length > 0 && (!lock || Date.parse(lock) <= now.getTime());
}

/** 이 실행(`runId`)이 아직 잠금을 갖고 있고 글이 여전히 자동 발행 승인 글이다. 쓰기와 Graph 단계 전에 본다. */
export function ownsLock(post: Post, runId: string, now: Date): boolean {
  const { lockedBy, lockedUntil } = post.publish;
  return (
    isAutoApproved(post) &&
    lockedBy === runId &&
    !!lockedUntil &&
    Date.parse(lockedUntil) > now.getTime()
  );
}

/**
 * 게시 작업이 끝난 뒤 쓸 글 상태. 트랜잭션에서 다시 읽은 글(`fresh`)의 채널 상태로만 판단한다.
 * 채널 상태는 단계마다 이미 저장했으므로 여기서 쓰지 않는다. 그사이 운영진이 고친 채널이 있으면 그것이 이긴다.
 * 운영진이 승인 상태나 발행 방식을 바꿨으면 글 상태도 건드리지 않는다(`{}`).
 */
export function finishPublish(
  fresh: Post,
): Pick<Partial<Post>, 'status' | 'error' | 'publishedUrls'> {
  const { instagram, threads } = fresh.publish;
  if (!isAutoApproved(fresh)) return {};
  if (instagram?.state === 'published' && threads?.state === 'published') {
    try {
      const next = transition(fresh, {
        type: 'markPosted',
        urls: { instagram: instagram.permalink ?? '', threads: threads.permalink ?? '' },
      });
      return { status: next.status, error: null, publishedUrls: next.publishedUrls };
    } catch (e) {
      if (!(e instanceof TransitionError)) throw e;
      return { status: 'failed', error: e.message };
    }
  }
  const error = META_PLATFORMS.filter((c) => fresh.publish[c]?.state !== 'published')
    .map((c) => `${META_PLATFORM_LABELS[c]}: ${fresh.publish[c]?.error ?? '게시하지 못했습니다'}`)
    .join(' / ');
  return { status: 'failed', error };
}
