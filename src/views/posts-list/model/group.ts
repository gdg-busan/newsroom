import { POST_TABS, type Post, type PostTab, postTab } from '@/entities/post';

export type PostFilter = { kind: Post['kind'] | 'all'; eventId: string | 'all' };

/** 필터를 거친 글을 탭별로 나눈다. 탭 안은 예약 시각(없으면 만든 시각)이 늦은 글부터다. */
export function groupPosts(posts: Post[], filter: PostFilter): Record<PostTab, Post[]> {
  const out = Object.fromEntries(POST_TABS.map((t) => [t.id, [] as Post[]])) as Record<
    PostTab,
    Post[]
  >;
  const at = (p: Post) => p.scheduledAt ?? p.createdAt;
  for (const p of [...posts].sort((a, b) => at(b).localeCompare(at(a)))) {
    if (filter.kind !== 'all' && p.kind !== filter.kind) continue;
    if (filter.eventId !== 'all' && p.eventId !== filter.eventId) continue;
    out[postTab(p)].push(p);
  }
  return out;
}
