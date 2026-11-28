'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type Event, getEventOps, type PublicFieldKey, subscribeEvent } from '@/entities/event';
import { type Meeting, subscribeMeetings } from '@/entities/meeting';
import { deleteEvent, EventForm, saveEvent } from '@/features/edit-event';
import { StagePosts, useRequestGeneration } from '@/features/generate-post';
import { TicketaPanel } from '@/features/link-ticketa';
import { ScheduleTable } from '@/features/plan-event-posts';
import { useFirestoreQuery } from '@/shared/lib/query';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_COLOR_LABELS, EVENT_TONES } from '@/shared/ui/event-color';
import { Skeleton } from '@/shared/ui/skeleton';

export function EventDetail({ id }: { id: string }) {
  const event = useFirestoreQuery<Event | null>(['events', id], (onData, onError) =>
    subscribeEvent(id, onData, onError),
  );
  const ops = useQuery({ queryKey: ['events', id, 'ops'], queryFn: () => getEventOps(id) });
  const meetings = useFirestoreQuery<Meeting[]>(['meetings', { eventId: id }], (onData, onError) =>
    subscribeMeetings({ eventId: id }, onData, onError),
  );
  const router = useRouter();
  const request = useRequestGeneration();
  const [deleteError, setDeleteError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const [saveError, setSaveError] = useState('');
  // 가져온 제안은 저장하지 않고 폼에 채운다. 저장은 운영진이 「저장」으로 한다.
  const [applied, setApplied] = useState<{
    seq: number;
    values: Partial<Record<PublicFieldKey, string>>;
  } | null>(null);

  if (event.isError)
    return (
      <div className="grid gap-4">
        <h1>행사</h1>
        <ErrorState title="행사를 불러오지 못했습니다." onRetry={() => window.location.reload()} />
      </div>
    );
  if (event.isPending || ops.isPending) return <Skeleton lines={6} />;
  if (event.data === null)
    return (
      <div className="grid max-w-xl gap-4">
        <h1>행사</h1>
        <EmptyState
          title="행사를 찾을 수 없습니다."
          description="지워졌거나 주소가 바뀐 행사일 수 있습니다."
          action={<Link href="/events">행사 목록으로 가기</Link>}
        />
      </div>
    );
  const current = event.data;
  const tone = EVENT_TONES[current.color];

  return (
    <div className="grid gap-x-8 gap-y-10 lg:grid-cols-12">
      <div className="grid min-w-0 content-start gap-10 lg:col-span-8">
        <div className="grid gap-2.5 border-t-4 pt-4" style={{ borderTopColor: tone.core }}>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex h-6 items-center rounded-[4px] border px-2 text-xs font-semibold"
              style={{ backgroundColor: tone.pastel, borderColor: tone.core }}
            >
              {current.public.name.value || current.title}
            </span>
            <span className="font-mono text-[13px] text-muted">
              행사 색 {EVENT_COLOR_LABELS[current.color]}
            </span>
          </div>
          <h1>{current.title}</h1>
        </div>
        {saveError && <ErrorText role="alert">{saveError}</ErrorText>}
        <TicketaPanel
          event={current}
          onApplyProposals={(values) =>
            setApplied((prev) => ({ seq: (prev?.seq ?? 0) + 1, values }))
          }
          onLink={async (ticketaEventId) => {
            setSaveError('');
            try {
              await saveEvent(current, {
                ...current,
                ticketa: { eventId: ticketaEventId, registeredCount: null, syncedAt: null },
              });
            } catch {
              setSaveError('저장하지 못했습니다. 다시 시도해 주세요.');
              throw new Error('link failed');
            }
          }}
        />
        <section aria-labelledby="sec-schedule" className="grid min-w-0 gap-2">
          <h2 id="sec-schedule">자동 일정</h2>
          <ScheduleTable
            event={current}
            onCreate={({ stage, day, postId }) =>
              request.mutateAsync({ eventId: current.id, stage, day, postId })
            }
          />
        </section>
        {ops.isError ? (
          <ErrorText role="alert">운영 정보를 불러오지 못했습니다.</ErrorText>
        ) : (
          <EventForm
            applyValues={applied}
            onApplied={(seq) => setApplied((a) => (a?.seq === seq ? null : a))}
            event={current}
            ops={ops.data}
            status={announcement}
            onSave={async (next, nextOps) => {
              setSaveError('');
              setAnnouncement('');
              try {
                const { recheckCount } = await saveEvent(current, next, nextOps);
                setAnnouncement(
                  recheckCount > 0
                    ? `게시글 ${recheckCount}건이 재확인 필요로 바뀌었습니다`
                    : '저장했습니다',
                );
              } catch {
                setSaveError('저장하지 못했습니다. 다시 시도해 주세요.');
              }
            }}
          />
        )}
        <section aria-labelledby="sec-delete" className="grid justify-items-start gap-2">
          <h2 id="sec-delete" className="text-base">
            행사 삭제
          </h2>
          <p className="max-w-prose text-sm text-muted">
            게시되지 않은 글은 함께 지워집니다. 게시한 글은 「삭제된 행사」로 남습니다. 연결된
            회의와 그 할 일은 지워지지 않고 일반 회의·일반 할 일로 옮겨집니다.
          </p>
          <ConfirmAction
            label="행사 삭제"
            confirmLabel="정말 삭제"
            size="default"
            onConfirm={async () => {
              setDeleteError('');
              try {
                if ((await deleteEvent(id)) === 'locked') {
                  setDeleteError(
                    '자동 발행 중인 글이 있어 삭제하지 못했습니다. 발행이 끝난 뒤 다시 시도해 주세요.',
                  );
                  return;
                }
                router.push('/events');
              } catch {
                setDeleteError('삭제하지 못했습니다. 다시 시도해 주세요.');
              }
            }}
          />
          <div role="alert">{deleteError && <ErrorText>{deleteError}</ErrorText>}</div>
        </section>
      </div>

      <aside aria-label="행사 요약" className="grid content-start gap-10 lg:col-span-4 lg:pt-5">
        <section aria-labelledby="sec-meetings">
          <h2 id="sec-meetings" className="mb-2 text-base">
            회의
          </h2>
          {meetings.isError ? (
            <ErrorText role="alert">회의를 불러오지 못했습니다.</ErrorText>
          ) : meetings.data?.length ? (
            <ul>
              {meetings.data.map((m) => (
                <li key={m.id} className="border-t border-line py-3">
                  <Link href={`/meetings/${m.id}`}>{m.title}</Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">회의가 없습니다.</p>
          )}
        </section>

        <section aria-labelledby="sec-posts">
          <h2 id="sec-posts" className="mb-2 text-base">
            게시글
          </h2>
          <StagePosts event={current} />
        </section>
      </aside>
    </div>
  );
}
