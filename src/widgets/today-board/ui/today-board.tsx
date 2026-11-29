'use client';

import { CalendarDays, TriangleAlert, Users } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useId } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import { type Meeting, subscribeMeetingsBetween } from '@/entities/meeting';
import {
  AWAITING_APPROVAL_STATUSES,
  deletedEventLabel,
  type Post,
  PostStatusTag,
  postTab,
  provisionalTitle,
  stageLabel,
  standaloneLabel,
  subscribePosts,
  subscribePostsByStatus,
} from '@/entities/post';
import {
  usageSummary,
  useMetaConnection,
  useMonthUsage,
  useSettings,
} from '@/features/manage-settings';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import { META_PLATFORM_LABELS, META_PLATFORMS, metaWarning } from '@/shared/lib/meta';
import { useFirestoreQuery } from '@/shared/lib/query';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tag } from '@/shared/ui/tag';
import { failedRecently, isUsageNearCap, todayRanges, USAGE_WARN_RATIO } from '../model/today';

const reload = () => window.location.reload();
const stamp = (iso: string) => `${seoulDate(iso).slice(5).replace('-', '.')} ${seoulTime(iso)}`;

function Card({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid content-start gap-3 border border-line bg-sheet p-4"
    >
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  );
}

type Load = { isError: boolean; isPending: boolean };

/** 오류와 로딩을 먼저 처리하고, 나머지는 `children`이 그린다. */
function Loaded({ loads, error, children }: { loads: Load[]; error: string; children: ReactNode }) {
  if (loads.some((l) => l.isError)) return <ErrorState title={error} onRetry={reload} />;
  if (loads.some((l) => l.isPending)) return <Skeleton lines={3} />;
  return children;
}

export function TodayBoard({ now = new Date() }: { now?: Date }) {
  const range = todayRanges(now);
  const pending = useFirestoreQuery<Post[]>(['posts', 'today-status'], (onData, onError) =>
    subscribePostsByStatus([...AWAITING_APPROVAL_STATUSES, 'failed'], onData, onError),
  );
  const week = useFirestoreQuery<Post[]>(['posts', { range: range.week }], (onData, onError) =>
    subscribePosts({ range: range.week }, onData, onError),
  );
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const meetings = useFirestoreQuery<Meeting[]>(
    ['meetings', { range: range.meetings }],
    (onData, onError) => subscribeMeetingsBetween(range.meetings, onData, onError),
  );
  const settings = useSettings();
  const usage = useMonthUsage(now);
  const meta = useMetaConnection();

  const eventName = (p: Post) => {
    const e = events.data?.find((x) => x.id === p.eventId);
    if (e) return e.title;
    return p.eventId ? deletedEventLabel(p) : standaloneLabel(p.kind);
  };
  const postLabel = (p: Post) =>
    p.kind === 'event'
      ? `${eventName(p)} ${p.stage ? stageLabel(p.stage, p.countdownDay) : ''}`.trim()
      : provisionalTitle(p);
  const postItem = (p: Post) => (
    <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
      <Link href={`/posts/${p.id}`}>{postLabel(p)}</Link>
      <span className="flex items-center gap-2 text-[13px] text-muted">
        {p.scheduledAt && <time dateTime={p.scheduledAt}>{stamp(p.scheduledAt)}</time>}
        <PostStatusTag status={p.status} />
      </span>
    </li>
  );

  const waiting = (pending.data ?? []).filter((p) => postTab(p) === 'waiting');
  const failed = (pending.data ?? []).filter((p) => failedRecently(p, now));
  const scheduled = (week.data ?? [])
    .filter((p) => p.status === 'approved' || p.status === 'posted')
    .sort((a, b) => (a.scheduledAt ?? a.createdAt).localeCompare(b.scheduledAt ?? b.createdAt));
  const upcomingEvents = (events.data ?? [])
    .filter((e) => {
      const date = e.public.date.value;
      return date >= range.events.from && date < range.events.to;
    })
    .sort((a, b) => a.public.date.value.localeCompare(b.public.date.value));
  const upcomingMeetings = [...(meetings.data ?? [])].sort((a, b) =>
    a.heldAt.localeCompare(b.heldAt),
  );

  const warnings: string[] = [];
  for (const p of META_PLATFORMS) {
    const a = meta.data?.[p];
    const w = a && metaWarning(a, now);
    if (w) warnings.push(`${META_PLATFORM_LABELS[p]}: ${w}`);
  }
  if (settings.data && usage.data) {
    const spent = usageSummary(usage.data, now).spentUsd;
    if (isUsageNearCap(spent, settings.data.monthlyCapUsd))
      warnings.push(
        `이번 달 AI 사용액이 월 한도의 ${USAGE_WARN_RATIO * 100}%를 넘었습니다. ($${spent.toFixed(2)} / $${settings.data.monthlyCapUsd})`,
      );
  }
  if (failed.length > 0)
    warnings.push(`최근 7일 안에 생성에 실패한 글 ${failed.length}건이 있습니다.`);

  return (
    <div className="grid gap-5 md:grid-cols-2">
      <Card title="승인 대기 글">
        <Loaded loads={[pending, events]} error="승인 대기 글을 불러오지 못했습니다.">
          {waiting.length === 0 ? (
            <EmptyState
              title="승인을 기다리는 글이 없습니다."
              action={<Link href="/posts/new">새 글</Link>}
            />
          ) : (
            <ul className="divide-y divide-line">{waiting.map(postItem)}</ul>
          )}
        </Loaded>
      </Card>
      <Card title="이번 주 예약·게시">
        <Loaded loads={[week, events]} error="이번 주 글을 불러오지 못했습니다.">
          {scheduled.length === 0 ? (
            <EmptyState
              title="이번 주에 예약했거나 게시한 글이 없습니다."
              action={<Link href="/calendar">달력 보기</Link>}
            />
          ) : (
            <ul className="divide-y divide-line">{scheduled.map(postItem)}</ul>
          )}
        </Loaded>
      </Card>
      <Card title="다가오는 행사와 회의">
        <Loaded loads={[events, meetings]} error="행사와 회의를 불러오지 못했습니다.">
          {upcomingEvents.length + upcomingMeetings.length === 0 ? (
            <EmptyState
              title="앞으로 잡힌 행사와 회의가 없습니다."
              description="행사는 30일, 회의는 7일 안의 일정을 보여 줍니다."
              action={
                <span className="flex flex-wrap gap-4">
                  <Link href="/events">행사 보기</Link>
                  <Link href="/meetings/new">새 회의</Link>
                </span>
              }
            />
          ) : (
            <ul className="divide-y divide-line">
              {upcomingEvents.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/events/${e.id}`}>{e.title}</Link>
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <time dateTime={e.public.date.value}>
                      {e.public.date.value.slice(5).replace('-', '.')}
                    </time>
                    <Tag icon={CalendarDays} label="행사" />
                  </span>
                </li>
              ))}
              {upcomingMeetings.map((m) => (
                <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <Link href={`/meetings/${m.id}`}>{m.title}</Link>
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <time dateTime={m.heldAt}>{stamp(m.heldAt)}</time>
                    <Tag icon={Users} label="회의" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </Card>
      <Card title="경고">
        <Loaded loads={[pending, settings, usage, meta]} error="경고를 확인하지 못했습니다.">
          {warnings.length === 0 ? (
            <EmptyState title="확인할 경고가 없습니다." />
          ) : (
            <ul className="grid gap-2">
              {warnings.map((w) => (
                <li key={w} className="flex items-start gap-1.5 text-sm">
                  <TriangleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                  {w}
                </li>
              ))}
            </ul>
          )}
        </Loaded>
      </Card>
    </div>
  );
}
