import type { Post } from '@/entities/post';
import { seoulDate } from '@/shared/lib/date';

type Range = { start: string; end: string };

/** 서울 기준으로 `scheduledAt`이 그 주(월~일) 안에 있는지. */
export function inWeek(post: Post, { start, end }: Range): boolean {
  if (!post.scheduledAt) return false;
  const day = seoulDate(post.scheduledAt);
  return day >= start && day <= end;
}

/** 그 주에 반려되지 않은 행사 글이 잡혀 있으면 소식 글을 만들지 않는다. */
export function shouldSkipNewsWeek(posts: Post[], range: Range): boolean {
  return posts.some((p) => p.kind === 'event' && p.status !== 'rejected' && inWeek(p, range));
}
