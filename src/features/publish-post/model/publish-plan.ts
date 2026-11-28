import { type Post, TransitionError, transition } from '@/entities/post';
import { META_PLATFORM_LABELS, META_PLATFORMS, type MetaPlatform } from '@/shared/lib/meta';

/** 한 번 잡으면 이 시간 동안 다른 실행이 같은 글을 잡지 않는다. */
export const PUBLISH_LOCK_MS = 10 * 60 * 1000;

/** 아직 `published`가 아닌 채널. */
export function planChannels(post: Post): MetaPlatform[] {
  return META_PLATFORMS.filter((c) => post.publish[c]?.state !== 'published');
}

const isDue = (post: Post, now: Date) =>
  post.status === 'approved' &&
  post.publishMode === 'auto' &&
  post.scheduledAt !== null &&
  Date.parse(post.scheduledAt) <= now.getTime() &&
  planChannels(post).length > 0;

/** 예약 시각이 지난 자동 발행 승인 글 중 올릴 채널이 남은 글. */
export function duePosts(posts: Post[], now: Date): Post[] {
  return posts.filter((p) => isDue(p, now));
}

/** 트랜잭션 안에서 최신 글로 판단한다. 잠금이 없거나 지났고 아직 대상이면 잡을 수 있다. */
export function claimable(post: Post, now: Date): boolean {
  const lock = post.publish.lockedUntil;
  return isDue(post, now) && (!lock || Date.parse(lock) <= now.getTime());
}

/**
 * 게시 작업이 끝난 뒤 쓸 필드. 채널 상태는 항상 저장하고 잠금을 푼다.
 * 그사이 운영진이 승인 상태를 바꿨으면 글 상태는 건드리지 않는다.
 */
export function finishPublish(fresh: Post, result: Post['publish']): Partial<Post> {
  const publish = { ...result, lockedUntil: null };
  if (fresh.status !== 'approved') return { publish };
  const { instagram, threads } = result;
  if (instagram?.state === 'published' && threads?.state === 'published') {
    try {
      const next = transition(fresh, {
        type: 'markPosted',
        urls: { instagram: instagram.permalink ?? '', threads: threads.permalink ?? '' },
      });
      return { status: next.status, error: null, publishedUrls: next.publishedUrls, publish };
    } catch (e) {
      if (!(e instanceof TransitionError)) throw e;
      return { status: 'failed', error: e.message, publish };
    }
  }
  const error = META_PLATFORMS.filter((c) => result[c]?.state !== 'published')
    .map((c) => `${META_PLATFORM_LABELS[c]}: ${result[c]?.error ?? '게시하지 못했습니다'}`)
    .join(' / ');
  return { status: 'failed', error, publish };
}
