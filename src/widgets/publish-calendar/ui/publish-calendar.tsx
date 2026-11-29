'use client';

import { useAtom } from 'jotai';
import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { type Event, subscribeEvents } from '@/entities/event';
import { type Meeting, subscribeMeetingsBetween } from '@/entities/meeting';
import {
  deletedEventLabel,
  type Post,
  postColor,
  provisionalTitle,
  STATUS_LABELS,
  stageLabel,
  standaloneLabel,
  subscribePosts,
} from '@/entities/post';
import { seoulTime } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { Dot } from '@/shared/ui/dot';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { EVENT_TONES, NEWS_COLOR } from '@/shared/ui/event-color';
import { Skeleton } from '@/shared/ui/skeleton';
import { STATUS_STYLE, TOKENS } from '@/shared/ui/tokens';
import { calendarMonthAtom } from '../model/calendar-atoms';
import { type Cell, monthGrid, monthQueryRange, shiftMonth } from '../model/month-grid';
import { useNarrowScreen } from '../model/use-narrow-screen';
import { NewMeetingDialog } from './new-meeting-dialog';

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

/** 회의 점과 범례의 점이 같은 색을 쓴다. */
const MEETING_DOT = TOKENS.ink;

function postTitle(post: Post, eventName: string) {
  if (post.kind === 'event')
    return `${eventName} ${post.stage ? stageLabel(post.stage, post.countdownDay) : ''}`.trim();
  return provisionalTitle(post);
}

export function PublishCalendar() {
  const [month, setMonth] = useAtom(calendarMonthAtom);
  const [dialog, setDialog] = useState<{ open: boolean; date: string | null }>({
    open: false,
    date: null,
  });
  const openDialog = (date: string | null) => setDialog({ open: true, date });
  const narrow = useNarrowScreen();
  const range = monthQueryRange(month);
  const posts = useFirestoreQuery<Post[]>(['posts', { range }], (onData, onError) =>
    subscribePosts({ range }, onData, onError),
  );
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const meetings = useFirestoreQuery<Meeting[]>(['meetings', { range }], (onData, onError) =>
    subscribeMeetingsBetween(range, onData, onError),
  );
  const [year, mm] = month.split('-').map(Number);
  const eventById = new Map((events.data ?? []).map((e) => [e.id, e]));
  // 행사 목록을 다 읽은 뒤에도 없는 행사는 삭제된 것이다.
  const eventName = (p: Post, e: Event | undefined) =>
    e?.title ?? (events.data && p.eventId ? deletedEventLabel(p) : '행사');
  const grid = monthGrid(month, posts.data ?? [], {
    events: events.data,
    meetings: meetings.data,
  });
  const failed = posts.isError || events.isError || meetings.isError;
  const loading = posts.isPending || events.isPending || meetings.isPending;
  const cells = grid.flat();
  const hasMeeting = cells.some((c) => c.meetings.length > 0);
  const empty = cells.every((c) => !c.posts.length && !c.events.length && !c.meetings.length);
  const legend = [
    ...new Map([
      ...cells
        .flatMap((c) => c.events)
        .map((e) => [e.id, { name: e.title, color: e.color }] as const),
      ...cells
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
    ]).entries(),
  ].map(([id, l]) => ({ id, ...l }));

  /**
   * 접근 가능한 이름은 `12월 3일 회의 만들기`다. 보이는 글자가 이름 안에 그대로 있어야 하므로(WCAG 2.5.3)
   * 「이 날」 대신 날짜를 화면 읽기 전용으로 앞에 붙이고 보이는 글자는 「회의 만들기」로 줄인다.
   */
  const dayButton = (cell: Cell, className = '') => (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className={`text-muted hover:text-ink ${className}`}
      onClick={() => openDialog(cell.date)}
    >
      <span className="sr-only">{`${Number(cell.date.slice(5, 7))}월 ${Number(cell.date.slice(8))}일`}</span>{' '}
      회의 만들기
    </Button>
  );

  const items = (cell: Cell) => (
    <>
      {cell.events.map((e) => {
        const tone = EVENT_TONES[e.color];
        return (
          <Link
            key={e.id}
            href={`/events/${e.id}`}
            className="flex items-center gap-1 rounded-[4px] border border-l-4 px-2 py-1 text-[13px] leading-snug font-semibold text-ink no-underline"
            style={{ backgroundColor: tone.pastel, borderColor: tone.core }}
          >
            <CalendarDays aria-hidden="true" className="size-3 shrink-0" />
            {/* 보이는 글자가 곧 링크 이름이다(WCAG 2.5.3). */}
            <span>행사 {e.title}</span>
          </Link>
        );
      })}
      {cell.meetings.map((m) => (
        <Link
          key={m.id}
          href={`/meetings/${m.id}`}
          className="flex min-h-6 items-start gap-1.5 py-0.5 text-[13px] leading-snug text-ink no-underline hover:underline"
        >
          <Dot color={MEETING_DOT} className="mt-1.5 size-2 shrink-0" />
          <span>
            {seoulTime(m.heldAt)} {m.title}
            <span className="sr-only"> (회의)</span>
          </span>
        </Link>
      ))}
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
                color: p.status === 'failed' ? TOKENS.error : STATUS_STYLE[p.status].fg,
              }}
            >
              {STATUS_LABELS[p.status]}
            </span>
          </Link>
        );
      })}
    </>
  );

  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>달력</h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" onClick={() => openDialog(null)}>
            새 회의
          </Button>
          <Button type="button" variant="outline" onClick={() => setMonth(shiftMonth(month, -1))}>
            이전 달
          </Button>
          <span className="px-2 font-mono text-[15px]">{month.replace('-', '.')}</span>
          <Button type="button" variant="outline" onClick={() => setMonth(shiftMonth(month, 1))}>
            다음 달
          </Button>
        </div>
      </div>
      <NewMeetingDialog
        date={dialog.date}
        open={dialog.open}
        onOpenChange={(open) => setDialog((d) => ({ ...d, open }))}
      />
      {failed && (
        <ErrorState title="일정을 불러오지 못했습니다." onRetry={() => window.location.reload()} />
      )}
      {loading && !failed && <Skeleton lines={2} />}
      {!loading && !failed && empty && <EmptyState title="이 달에 행사·회의·글이 없습니다." />}
      {(legend.length > 0 || hasMeeting) && (
        <ul aria-label="범례" className="flex flex-wrap gap-4 text-[13px] text-muted">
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
          {hasMeeting && (
            <li className="inline-flex items-center gap-1.5">
              <Dot color={MEETING_DOT} className="size-2.5" />
              회의
            </li>
          )}
        </ul>
      )}
      {narrow ? (
        !empty && (
          <ul aria-label={`${mm}월 일정`} className="grid gap-3">
            {cells
              .filter((c) => c.posts.length + c.events.length + c.meetings.length > 0)
              .map((cell) => (
                <li key={cell.date} className="grid gap-1.5 border-t border-line pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <time dateTime={cell.date} className="font-mono text-[13px] tabular-nums">
                      {cell.date.slice(5, 7)}.{cell.date.slice(8)}
                    </time>
                    {/* 좁은 화면(터치)에는 마우스 올림이 없어 늘 보인다. */}
                    {dayButton(cell)}
                  </div>
                  {items(cell)}
                </li>
              ))}
          </ul>
        )
      ) : (
        <div className="relative overflow-x-auto">
          <table className="w-full table-fixed border-collapse">
            <caption className="sr-only">{`${year}년 ${mm}월 일정`}</caption>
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
                    <td key={cell.date} className="group h-28 border-b border-line p-2 align-top">
                      <div className="grid gap-1.5">
                        <div className="flex items-start justify-between gap-1">
                          <time
                            dateTime={cell.date}
                            className={`font-mono text-[13px] tabular-nums ${cell.inMonth ? '' : 'text-muted'}`}
                          >
                            {Number(cell.date.slice(5, 7))}.{cell.date.slice(8)}
                          </time>
                          {/* 키보드 포커스로도 닿도록 숨기지 않고 투명하게 둔다. */}
                          {dayButton(
                            cell,
                            'h-5 px-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100',
                          )}
                        </div>
                        {items(cell)}
                      </div>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
