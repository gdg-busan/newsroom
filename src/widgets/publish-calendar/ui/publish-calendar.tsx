'use client';

import { useAtom } from 'jotai';
import Link from 'next/link';
import { type Event, subscribeEvents } from '@/entities/event';
import {
  deletedEventLabel,
  type Post,
  postColor,
  STAGE_LABELS,
  STATUS_LABELS,
  standaloneLabel,
  subscribePosts,
} from '@/entities/post';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { EVENT_TONES, NEWS_COLOR } from '@/shared/ui/event-color';
import { Skeleton } from '@/shared/ui/skeleton';
import { STATUS_STYLE, TOKENS } from '@/shared/ui/tokens';
import { calendarMonthAtom } from '../model/calendar-atoms';
import { monthGrid, monthQueryRange, shiftMonth } from '../model/month-grid';

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

function postTitle(post: Post, eventName: string) {
  if (post.kind === 'event')
    return `${eventName} ${post.stage ? STAGE_LABELS[post.stage] : ''}`.trim();
  return post.content?.instagram.slides[0]?.title || standaloneLabel(post.kind);
}

export function PublishCalendar() {
  const [month, setMonth] = useAtom(calendarMonthAtom);
  const range = monthQueryRange(month);
  const posts = useFirestoreQuery<Post[]>(['posts', { range }], (onData, onError) =>
    subscribePosts({ range }, onData, onError),
  );
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const [year, mm] = month.split('-').map(Number);
  const eventById = new Map((events.data ?? []).map((e) => [e.id, e]));
  // 행사 목록을 다 읽은 뒤에도 없는 행사는 삭제된 것이다.
  const eventName = (p: Post, e: Event | undefined) =>
    e?.title ?? (events.data && p.eventId ? deletedEventLabel(p) : '행사');
  const grid = monthGrid(month, posts.data ?? []);
  const legend = [
    ...new Map(
      grid
        .flat()
        .flatMap((c) => c.posts)
        .map((p) => {
          const e = p.eventId ? eventById.get(p.eventId) : undefined;
          if (p.kind === 'event' && !e && p.eventId)
            return [p.eventId, { name: eventName(p, e), color: NEWS_COLOR }] as const;
          if (e) return [e.id, { name: e.title, color: e.color }] as const;
          return [
            p.kind,
            { name: standaloneLabel(p.kind), color: postColor(p.kind, undefined, NEWS_COLOR) },
          ] as const;
        }),
    ).entries(),
  ].map(([id, l]) => ({ id, ...l }));

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>발행 달력</h1>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={() => setMonth(shiftMonth(month, -1))}>
            이전 달
          </Button>
          <span className="px-2 font-mono text-[15px]">{month.replace('-', '.')}</span>
          <Button type="button" variant="outline" onClick={() => setMonth(shiftMonth(month, 1))}>
            다음 달
          </Button>
        </div>
      </div>
      {(posts.isError || events.isError) && (
        <ErrorState
          title="발행 일정을 불러오지 못했습니다."
          onRetry={() => window.location.reload()}
        />
      )}
      {(posts.isPending || events.isPending) && !posts.isError && !events.isError && (
        <Skeleton lines={2} />
      )}
      {posts.data?.length === 0 && <EmptyState title="이 달에 예약하거나 만든 글이 없습니다." />}
      {legend.length > 0 && (
        <ul aria-label="행사 색" className="flex flex-wrap gap-4 text-[13px] text-muted">
          {legend.map((l) => (
            <li key={l.id} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="size-3 rounded-[2px] border"
                style={{
                  backgroundColor: EVENT_TONES[l.color].pastel,
                  borderColor: EVENT_TONES[l.color].core,
                }}
              />
              {l.name}
            </li>
          ))}
        </ul>
      )}
      <table className="w-full table-fixed border-collapse">
        <caption className="sr-only">{`${year}년 ${mm}월 발행 일정`}</caption>
        <thead>
          <tr>
            {DAYS.map((d) => (
              <th
                key={d}
                scope="col"
                className="border-b border-border px-2 py-1.5 text-left text-[13px] font-semibold text-muted"
              >
                {d}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((week) => (
            <tr key={week[0].date}>
              {week.map((cell) => (
                <td key={cell.date} className="h-28 border-b border-line p-2 align-top">
                  <div className="grid gap-1.5">
                    <time
                      dateTime={cell.date}
                      className={`font-mono text-[13px] tabular-nums ${cell.inMonth ? '' : 'text-muted'}`}
                    >
                      {Number(cell.date.slice(5, 7))}.{cell.date.slice(8)}
                    </time>
                    {cell.posts.map((p) => {
                      const event = p.eventId ? eventById.get(p.eventId) : undefined;
                      const tone = EVENT_TONES[postColor(p.kind, event?.color, NEWS_COLOR)];
                      const title = postTitle(p, eventName(p, event));
                      return (
                        <Link
                          key={p.id}
                          href={`/posts/${p.id}`}
                          className="grid gap-0.5 rounded-[4px] border px-2 py-1.5 text-ink no-underline"
                          style={{ backgroundColor: tone.pastel, borderColor: tone.core }}
                        >
                          {/* 링크 이름은 보이는 글자에서 온다(WCAG 2.5.3). 공백으로 제목과 상태를 띄운다. */}
                          <span className="text-[13px] leading-snug font-semibold">{title}</span>{' '}
                          <span
                            className="text-xs font-semibold"
                            style={{
                              color:
                                p.status === 'failed' ? TOKENS.error : STATUS_STYLE[p.status].fg,
                            }}
                          >
                            {STATUS_LABELS[p.status]}
                          </span>
                        </Link>
                      );
                    })}
                  </div>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
