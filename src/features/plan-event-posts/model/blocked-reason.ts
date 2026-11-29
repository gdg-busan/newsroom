import { isStaleGeneration, type Post, regenerateBlockedReason } from '@/entities/post';

/** 다시 만들 수 없는 이유. 없으면 `null`. 서버(`markGenerating`)도 같은 조건으로 막는다. */
export function blockedReason(post: Post, now: number): string | null {
  const reason = regenerateBlockedReason(post, now);
  if (reason) return reason;
  if (post.status === 'generating' && !isStaleGeneration(post, now)) return '글을 만드는 중입니다';
  return null;
}
