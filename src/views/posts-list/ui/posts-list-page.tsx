'use client';

import { TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import {
  deletedEventLabel,
  POST_KIND_LABELS,
  POST_KINDS,
  POST_TABS,
  type Post,
  PostKindTag,
  PostStatusTag,
  type PostTab,
  postTab,
  provisionalTitle,
  stageLabel,
  subscribeAllPosts,
} from '@/entities/post';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Tag } from '@/shared/ui/tag';
import { groupPosts, type PostFilter } from '../model/group';

const stamp = (iso: string) => `${seoulDate(iso).slice(5).replace('-', '.')} ${seoulTime(iso)}`;

const EMPTY: Record<PostTab, string> = {
  waiting: '승인을 기다리는 글이 없습니다.',
  scheduled: '예약한 글이 없습니다.',
  generating: '생성 중인 글이 없습니다.',
  failed: '실패한 글이 없습니다.',
  posted: '게시한 글이 없습니다.',
  rejected: '반려한 글이 없습니다.',
};

export type PostsListQuery = { tab: PostTab } & PostFilter;

/** 탭·필터는 주소(`?tab=&kind=&event=`)에 둔다. 다른 운영진에게 같은 목록을 건넬 수 있다. */
export function PostsListPage({ tab, kind, eventId }: PostsListQuery) {
  const router = useRouter();
  const pathname = usePathname();
  const posts = useFirestoreQuery<Post[]>(['posts', 'all'], subscribeAllPosts);
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);

  const go = (next: Partial<PostsListQuery>) => {
    const q = { tab, kind, eventId, ...next };
    const params = new URLSearchParams();
    if (q.tab !== 'waiting') params.set('tab', q.tab);
    if (q.kind !== 'all') params.set('kind', q.kind);
    if (q.eventId !== 'all') params.set('event', q.eventId);
    const search = params.toString();
    router.replace(search ? `${pathname}?${search}` : pathname, { scroll: false });
  };

  const eventTitle = (p: Post) =>
    events.data?.find((e) => e.id === p.eventId)?.title ??
    (p.eventId ? deletedEventLabel(p) : null);
  const label = (p: Post) =>
    p.kind === 'event'
      ? `${eventTitle(p) ?? '행사'} ${p.stage ? stageLabel(p.stage, p.countdownDay) : ''}`.trim()
      : provisionalTitle(p);
  const newPost = <Link href="/posts/new">새 글</Link>;

  return (
    <div className="grid max-w-4xl gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1>글</h1>
        <Button asChild>
          <Link href="/posts/new" data-plain>
            새 글
          </Link>
        </Button>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor="posts-kind">종류</Label>
          <Select value={kind} onValueChange={(v) => go({ kind: v as PostFilter['kind'] })}>
            <SelectTrigger id="posts-kind" className="min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">모든 종류</SelectItem>
              {POST_KINDS.map((k) => (
                <SelectItem key={k} value={k}>
                  {POST_KIND_LABELS[k]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="posts-event">행사</Label>
          <Select value={eventId} onValueChange={(v) => go({ eventId: v })}>
            <SelectTrigger id="posts-event" className="min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">모든 행사</SelectItem>
              {events.data?.map((e) => (
                <SelectItem key={e.id} value={e.id}>
                  {e.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      {posts.isError || events.isError ? (
        <ErrorState
          title="글 목록을 불러오지 못했습니다."
          onRetry={() => window.location.reload()}
        />
      ) : posts.isPending || events.isPending ? (
        <Skeleton lines={5} />
      ) : (
        <PostTabs
          groups={groupPosts(posts.data, { kind, eventId })}
          tab={tab}
          onTab={(t) => go({ tab: t })}
          renderRow={(p) => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <span className="grid gap-0.5">
                <Link href={`/posts/${p.id}`} className="font-semibold">
                  {label(p)}
                </Link>
                {p.kind === 'event' && eventTitle(p) && (
                  <span className="text-[13px] text-muted">{eventTitle(p)}</span>
                )}
              </span>
              <span className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
                {p.scheduledAt && (
                  <span>
                    예약 <time dateTime={p.scheduledAt}>{stamp(p.scheduledAt)}</time>
                  </span>
                )}
                {p.issues.length > 0 && postTab(p) === 'waiting' && (
                  <Tag icon={TriangleAlert} label={`검사 문제 ${p.issues.length}`} />
                )}
                <PostKindTag kind={p.kind} />
                <PostStatusTag status={p.status} />
              </span>
            </li>
          )}
          empty={(t) => <EmptyState title={EMPTY[t]} action={newPost} />}
        />
      )}
    </div>
  );
}

function PostTabs({
  groups,
  tab,
  onTab,
  renderRow,
  empty,
}: {
  groups: Record<PostTab, Post[]>;
  tab: PostTab;
  onTab: (t: PostTab) => void;
  renderRow: (p: Post) => ReactNode;
  empty: (t: PostTab) => ReactNode;
}) {
  return (
    <Tabs value={tab} onValueChange={(v) => onTab(v as PostTab)}>
      <TabsList aria-label="글 상태" className="flex-wrap gap-x-6 gap-y-0">
        {POST_TABS.map((t) => (
          <TabsTrigger key={t.id} value={t.id}>
            {t.label} <span className="font-mono tabular-nums">{groups[t.id].length}</span>
          </TabsTrigger>
        ))}
      </TabsList>
      {POST_TABS.map((t) => (
        <TabsContent key={t.id} value={t.id}>
          {groups[t.id].length === 0 ? (
            empty(t.id)
          ) : (
            <ul className="divide-y divide-line border-y border-line">
              {groups[t.id].map(renderRow)}
            </ul>
          )}
        </TabsContent>
      ))}
    </Tabs>
  );
}
