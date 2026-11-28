import type { PublicFieldKey } from '@/entities/event/@x/post';
import type { Post, PostStatus } from './schema';

const RECHECKABLE: PostStatus[] = ['draft', 'approved', 'needsRecheck'];

/** 바뀐 공개 정보를 쓴 글 중 아직 게시되지 않은 글의 id. */
export function postsNeedingRecheck(posts: Post[], changed: PublicFieldKey[]): string[] {
  return posts
    .filter((p) => RECHECKABLE.includes(p.status) && p.usedFields.some((k) => changed.includes(k)))
    .map((p) => p.id);
}
