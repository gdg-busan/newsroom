import type { Post } from '@/entities/post';

/**
 * 글 목록 탭(설계자 판단). 상태마다 탭이 하나다. 검사 문제가 없는 초안과 재확인 필요는 승인만 하면 되는
 * 「승인 대기」, 검사 문제가 남은 초안과 실패한 글은 손볼 것이 남은 「초안」이다.
 */
export const POST_TABS = [
  { id: 'waiting', label: '승인 대기' },
  { id: 'scheduled', label: '예약' },
  { id: 'draft', label: '초안' },
  { id: 'generating', label: '생성 중' },
  { id: 'posted', label: '게시됨' },
  { id: 'rejected', label: '반려' },
] as const;
export type PostTab = (typeof POST_TABS)[number]['id'];

export function postTab(post: Pick<Post, 'status' | 'issues'>): PostTab {
  switch (post.status) {
    case 'needsRecheck':
      return 'waiting';
    case 'draft':
      return post.issues.length ? 'draft' : 'waiting';
    case 'failed':
      return 'draft';
    case 'approved':
      return 'scheduled';
    case 'generating':
    case 'posted':
    case 'rejected':
      return post.status;
  }
}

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
