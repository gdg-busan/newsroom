// biome-ignore-all lint/a11y/noRedundantRoles: 좁은 화면에서 표 요소의 display를 바꾸면 일부 화면 낭독기가 표 의미를 잃으므로 역할을 명시한다.
'use client';

import { CalendarDays } from 'lucide-react';
import Link from 'next/link';
import { type Event, subscribeEvents } from '@/entities/event';
import { type Meeting, subscribeAllMeetings } from '@/entities/meeting';
import { subscribeAllTasks, type Task } from '@/entities/task';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { buttonVariants } from '@/shared/ui/button';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tag } from '@/shared/ui/tag';

const stamp = (iso: string) => `${seoulDate(iso).slice(5).replace('-', '.')} ${seoulTime(iso)}`;
const TH = 'border-b border-border px-3 py-2 text-left text-[13px] font-semibold text-muted';
const TD = 'border-b border-line px-3 py-2.5 align-top max-sm:border-b-0 max-sm:px-0 max-sm:py-1';

export function MeetingsListPage() {
  const meetings = useFirestoreQuery<Meeting[]>(['meetings', 'all'], subscribeAllMeetings);
  const events = useFirestoreQuery<Event[]>(['events'], subscribeEvents);
  const tasks = useFirestoreQuery<Task[]>(['tasks', 'all'], subscribeAllTasks);
  const loads = [meetings, events, tasks];

  const eventTitle = new Map((events.data ?? []).map((e) => [e.id, e.title]));
  const taskCount = new Map<string, number>();
  for (const t of tasks.data ?? [])
    taskCount.set(t.meetingId, (taskCount.get(t.meetingId) ?? 0) + 1);
  const create = (
    <Link href="/meetings/new" className={buttonVariants()} data-plain>
      새 회의
    </Link>
  );

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1>회의</h1>
        {create}
      </div>
      {loads.some((l) => l.isError) ? (
        <ErrorState
          title="회의 목록을 불러오지 못했습니다."
          onRetry={() => window.location.reload()}
        />
      ) : loads.some((l) => l.isPending) ? (
        <Skeleton lines={4} />
      ) : meetings.data?.length === 0 ? (
        <EmptyState
          title="아직 회의가 없습니다."
          description="회의를 만들면 안건과 메모, 할 일을 함께 적을 수 있습니다."
          action={create}
        />
      ) : (
        <div className="relative overflow-x-auto">
          <table role="table" className="w-full border-collapse max-sm:block">
            <caption className="sr-only">회의 목록</caption>
            <thead role="rowgroup" className="max-sm:sr-only">
              <tr role="row">
                <th role="columnheader" scope="col" className={TH}>
                  날짜·시간
                </th>
                <th role="columnheader" scope="col" className={TH}>
                  제목
                </th>
                <th role="columnheader" scope="col" className={TH}>
                  연결 행사
                </th>
                <th role="columnheader" scope="col" className={`${TH} text-right`}>
                  할 일 수
                </th>
              </tr>
            </thead>
            <tbody role="rowgroup" className="max-sm:block">
              {meetings.data?.map((m) => {
                const title = m.eventId ? eventTitle.get(m.eventId) : undefined;
                return (
                  <tr
                    role="row"
                    key={m.id}
                    className="max-sm:grid max-sm:grid-cols-[auto_1fr] max-sm:items-center max-sm:gap-x-3 max-sm:border-b max-sm:border-line max-sm:px-1 max-sm:py-2.5"
                  >
                    <td
                      role="cell"
                      className={`${TD} font-mono text-[13px] whitespace-nowrap tabular-nums`}
                    >
                      <time dateTime={m.heldAt}>{stamp(m.heldAt)}</time>
                    </td>
                    <td role="cell" className={TD}>
                      <Link href={`/meetings/${m.id}`} className="font-semibold">
                        {m.title}
                      </Link>
                    </td>
                    <td role="cell" className={`${TD} max-sm:col-start-1`}>
                      {title && <Tag icon={CalendarDays} label={title} />}
                    </td>
                    <td
                      role="cell"
                      className={`${TD} text-right font-mono tabular-nums max-sm:text-left max-sm:before:font-sans max-sm:before:content-['할_일_']`}
                    >
                      {taskCount.get(m.id) ?? 0}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
