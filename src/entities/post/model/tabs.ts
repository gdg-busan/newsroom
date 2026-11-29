import { type Post, type PostStatus, standaloneLabel } from './schema';

/**
 * 글 상태 탭. 「글」 목록과 「오늘」의 승인 대기가 이 정의를 함께 쓴다. 상태마다 탭 하나다.
 * 검사 문제가 남은 초안도 승인 대기에 두고, 목록이 「검사 문제 n」으로 따로 알린다.
 */
export const POST_TABS = [
  { id: 'waiting', label: '승인 대기' },
  { id: 'scheduled', label: '예약' },
  { id: 'generating', label: '생성 중' },
  { id: 'failed', label: '실패' },
  { id: 'posted', label: '게시됨' },
  { id: 'rejected', label: '반려' },
] as const;
export type PostTab = (typeof POST_TABS)[number]['id'];

const TAB_OF: Record<PostStatus, PostTab> = {
  draft: 'waiting',
  needsRecheck: 'waiting',
  approved: 'scheduled',
  generating: 'generating',
  failed: 'failed',
  posted: 'posted',
  rejected: 'rejected',
};

export const postTab = (post: Pick<Post, 'status'>): PostTab => TAB_OF[post.status];

/** 승인 대기 탭의 상태. 「오늘」은 이 상태로 글을 구독한다. */
export const AWAITING_APPROVAL_STATUSES = (Object.keys(TAB_OF) as PostStatus[]).filter(
  (s) => TAB_OF[s] === 'waiting',
);

const PROVISIONAL_MAX = 30;

/**
 * 일반 글의 제목. 카드 첫 장 제목이 없으면(생성 중·실패) 메모 앞부분을, 메모가 없는 생성 중 기술 소식은
 * 「기술 소식 (생성 중)」을, 그 밖에는 종류 이름을 쓴다.
 */
export function provisionalTitle(post: Pick<Post, 'kind' | 'status' | 'memo' | 'content'>): string {
  const title = post.content?.instagram.slides[0]?.title;
  if (title) return title;
  const memo = post.memo?.replace(/\s+/g, ' ').trim();
  if (memo) return memo.length > PROVISIONAL_MAX ? `${memo.slice(0, PROVISIONAL_MAX)}…` : memo;
  if (post.kind === 'news' && post.status === 'generating') return '기술 소식 (생성 중)';
  return standaloneLabel(post.kind);
}
