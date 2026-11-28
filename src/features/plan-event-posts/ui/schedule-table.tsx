'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  computeSchedule,
  type Event,
  type RowKey,
  type ScheduleRow,
  type ScheduleState,
  saveSchedule,
  setRowDueDate,
  setRowEnabled,
} from '@/entities/event';
import { type Post, stageLabel, subscribePosts } from '@/entities/post';
import { effectiveAutoSchedule, type Settings, subscribeSettings } from '@/entities/settings';
import { isDateString, seoulToday } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Skeleton } from '@/shared/ui/skeleton';
import { StatusTag } from '@/shared/ui/status-tag';
import type { StatusTone } from '@/shared/ui/tokens';

const STATE_TAGS: Record<ScheduleState, { label: string; tone: StatusTone }> = {
  planned: { label: '예정', tone: 'draft' },
  due: { label: '곧 생성', tone: 'generating' },
  past: { label: '지남', tone: 'rejected' },
  needsConfirm: { label: '확정 필요', tone: 'needsRecheck' },
  exists: { label: '글 있음', tone: 'approved' },
};

/**
 * 행사 상세의 자동 일정 표. 단계·D-값마다 한 줄이다. 켜기·예정일은 바로 저장하고,
 * 「지금 만들기」는 지난 단계와 글이 있는 단계(다시 만들기)에도 쓸 수 있다. 생성 요청은 위 계층이 `onCreate`로 넘긴다.
 */
export function ScheduleTable({
  event,
  onCreate,
}: {
  event: Event;
  onCreate: (row: RowKey & { postId: string }) => Promise<unknown>;
}) {
  const settings = useFirestoreQuery<Settings>(['settings'], subscribeSettings);
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: event.id }], (onData, onError) =>
    subscribePosts({ eventId: event.id }, onData, onError),
  );
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  if (settings.isError || posts.isError)
    return <ErrorText role="alert">자동 일정을 불러오지 못했습니다.</ErrorText>;
  if (settings.isPending || posts.isPending) return <Skeleton lines={4} />;

  const auto = effectiveAutoSchedule(settings.data);
  const rows = computeSchedule(event, auto, seoulToday(), new Set(posts.data.map((p) => p.id)));
  const label = (r: ScheduleRow) => stageLabel(r.stage, r.day);

  async function run(row: ScheduleRow, action: () => Promise<unknown>, done: string) {
    setStatus('');
    setError('');
    setBusy(row.postId);
    try {
      await action();
      setStatus(done);
    } catch (e) {
      const reason = e instanceof Error && e.message ? e.message : '저장하지 못했습니다';
      setError(`${label(row)}: ${reason}`);
    } finally {
      setBusy(null);
    }
  }

  const changeDate = (row: ScheduleRow, value: string) => {
    if (!isDateString(value) || value === row.dueDate) return;
    const next = setRowDueDate(event, auto, row, value);
    if (!next) {
      setError(
        `${label(row)}: 카운트다운은 행사 1~60일 전이고 다른 D-값과 겹치지 않는 날로 정해 주세요`,
      );
      return;
    }
    void run(row, () => saveSchedule(event.id, next), `${label(row)} 예정일을 바꿨습니다`);
  };

  return (
    <div className="grid gap-3">
      <p className="max-w-prose text-[13px] text-muted">
        켠 단계는 예정일 {auto.draftLeadDays}일 전에 초안을 만듭니다. 게시는 승인한 뒤에만 합니다.
      </p>
      {/* `relative`: 표 안의 `sr-only`(absolute)가 스크롤 영역 밖으로 나가 화면 전체를 넓히지 않게 한다. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: 좁은 화면에서 키보드로 표를 가로 스크롤한다 */}
      <section aria-label="자동 일정 표" tabIndex={0} className="relative overflow-x-auto">
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="text-left text-[13px] text-muted">
              <th scope="col" className="py-2 pr-3 font-semibold">
                단계
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                예정일
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                상태
              </th>
              <th scope="col" className="py-2 pr-3 font-semibold">
                켜기
              </th>
              <th scope="col" className="py-2 font-semibold">
                <span className="sr-only">만들기</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const name = label(row);
              const tag = STATE_TAGS[row.state];
              const rowBusy = busy === row.postId;
              return (
                <tr key={row.postId} className="border-t border-line align-middle">
                  <th scope="row" className="py-2.5 pr-3 text-left font-semibold">
                    {name}
                    {row.custom && <span className="ml-1.5 text-xs text-muted">직접 정함</span>}
                  </th>
                  <td className="py-2.5 pr-3">
                    {row.dueDate || row.stage !== 'deadlineReminder' ? (
                      <Input
                        key={row.dueDate ?? ''}
                        type="date"
                        className="w-40"
                        aria-label={`${name} 예정일`}
                        defaultValue={row.dueDate ?? ''}
                        disabled={rowBusy || (!row.dueDate && row.stage === 'countdown')}
                        onChange={(e) => changeDate(row, e.target.value)}
                      />
                    ) : (
                      <span className="text-[13px] text-muted">신청 마감일 확정 뒤 정해집니다</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    {row.state === 'exists' ? (
                      <Link href={`/posts/${row.postId}`} aria-label={`${name} 글 보기`}>
                        <StatusTag {...tag} />
                      </Link>
                    ) : (
                      <StatusTag {...tag} />
                    )}
                  </td>
                  <td className="py-2.5 pr-3">
                    <input
                      type="checkbox"
                      className="size-[18px] accent-ink"
                      aria-label={`${name} 켜기`}
                      checked={row.enabled}
                      disabled={rowBusy}
                      onChange={(e) => {
                        const on = e.target.checked;
                        void run(
                          row,
                          () => saveSchedule(event.id, setRowEnabled(event, auto, row, on)),
                          `${name} 단계를 ${on ? '켰습니다' : '껐습니다'}`,
                        );
                      }}
                    />
                  </td>
                  <td className="py-2.5 text-right">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      aria-label={`${name} 지금 만들기`}
                      disabled={rowBusy}
                      onClick={() =>
                        run(row, () => onCreate(row), `${name} 초안을 만들기 시작했습니다`)
                      }
                    >
                      지금 만들기
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      <p role="status" className="text-[13px] text-muted">
        {status}
      </p>
      <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
    </div>
  );
}
