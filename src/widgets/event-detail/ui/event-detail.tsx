'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type Event, getEventOps, type PublicFieldKey, subscribeEvent } from '@/entities/event';
import { type Meeting, subscribeMeetings } from '@/entities/meeting';
import { type Survey, subscribeSurvey } from '@/entities/survey';
import {
  deleteEvent,
  EventForm,
  type EventFormPatch,
  type EventFormSection,
  saveEvent,
} from '@/features/edit-event';
import { useRequestGeneration } from '@/features/generate-post';
import { SurveyImport } from '@/features/import-survey';
import { TicketaPanel } from '@/features/link-ticketa';
import { ReviewPostAction, ScheduleTable } from '@/features/plan-event-posts';
import { ReviewPhotoGrid } from '@/features/upload-review-photos';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { buttonVariants } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_COLOR_LABELS, EVENT_TONES } from '@/shared/ui/event-color';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { SectionIndex } from '@/shared/ui/section-index';
import { Skeleton } from '@/shared/ui/skeleton';

const SECTIONS = [
  ['sec-overview', '개요'],
  ['sec-posts', '일정·글'],
  ['sec-meetings', '회의'],
  ['sec-ops', '운영'],
  ['sec-retro', '후기 재료'],
  ['sec-survey', '만족도'],
] as const;

const stamp = (iso: string) => `${seoulDate(iso).slice(5).replace('-', '.')} ${seoulTime(iso)}`;

/** `surveyDashboard`는 위젯끼리 import하지 않으려고 views 계층이 끼워 넣는다. */
export function EventDetail({ id, surveyDashboard }: { id: string; surveyDashboard?: ReactNode }) {
  const event = useFirestoreQuery<Event | null>(['events', id], (onData, onError) =>
    subscribeEvent(id, onData, onError),
  );
  const ops = useQuery({ queryKey: ['events', id, 'ops'], queryFn: () => getEventOps(id) });
  const meetings = useFirestoreQuery<Meeting[]>(['meetings', { eventId: id }], (onData, onError) =>
    subscribeMeetings({ eventId: id }, onData, onError),
  );
  const survey = useFirestoreQuery<Survey | null>(['surveys', id], (onData, onError) =>
    subscribeSurvey(id, onData, onError),
  );
  const router = useRouter();
  const request = useRequestGeneration();
  const [deleteError, setDeleteError] = useState('');
  // 폼 구역의 저장 안내와 실패는 저장 바가 보인다. 여기서는 티켓타코 연결 실패만 둔다.
  const [ticketaError, setTicketaError] = useState(false);
  // 저장 바는 여러 구역을 차례로 저장한다. 뒤 구역이 앞 구역이 쓴 값을 덮지 않게 마지막으로 쓴 행사를 들고 있다.
  // 구독 값이 바뀌면 그 값으로 맞춘다.
  const latest = useRef<Event | null>(null);
  useEffect(() => {
    latest.current = event.data ?? null;
  }, [event.data]);
  // 가져온 제안은 저장하지 않고 폼에 채운다. 저장은 운영진이 저장 바의 「저장」으로 한다.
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
  if (event.isPending || ops.isPending)
    return (
      <div className="grid gap-6">
        <h1>행사</h1>
        <Skeleton lines={6} className="max-w-3xl" />
      </div>
    );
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
  const failed = '저장하지 못했습니다. 다시 시도해 주세요.';

  // 구역의 값만 최신 행사 위에 얹어 저장한다. 다른 구역의 값은 구독으로 받은 지금 값을 그대로 쓴다.
  // 실패는 던져 저장 바가 알린다. 재확인 건수만 저장 바 안내로 돌려준다.
  const saveSection = async ({ ops: nextOps, ...patch }: EventFormPatch) => {
    const base = latest.current ?? current;
    const next = { ...base, ...patch };
    const { recheckCount } = await saveEvent(base, next, nextOps);
    latest.current = next;
    if (recheckCount > 0) return `게시글 ${recheckCount}건이 재확인 필요로 바뀌었습니다`;
  };
  const formProps = (section: EventFormSection) => ({
    section,
    event: current,
    ops: ops.data ?? { budget: '', contacts: '', notes: '' },
    onSave: saveSection,
  });

  return (
    <SaveGroup>
      <div className="grid gap-8">
        <div className="grid gap-2.5 border-t-4 pt-4" style={{ borderTopColor: tone.core }}>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="inline-flex h-6 items-center rounded-[4px] border px-2 text-xs font-semibold"
              style={{ backgroundColor: tone.pastel, borderColor: tone.core }}
            >
              {current.public.name.value || current.title}
            </span>
            <span className="text-[13px] text-muted">
              행사 색 {EVENT_COLOR_LABELS[current.color]}
            </span>
          </div>
          <h1>{current.title}</h1>
        </div>

        <SectionIndex label="행사 섹션" sections={SECTIONS}>
          <section aria-labelledby="sec-overview" className="grid gap-4">
            <h2 id="sec-overview">개요</h2>
            <EventForm
              {...formProps('overview')}
              applyValues={applied}
              onApplied={(seq) => setApplied((a) => (a?.seq === seq ? null : a))}
            />
          </section>

          <section
            aria-labelledby="sec-posts"
            className="grid min-w-0 gap-8 border-t border-line pt-8"
          >
            <div>
              <h2 id="sec-posts">일정·글</h2>
              <div role="alert">{ticketaError && <ErrorText>{failed}</ErrorText>}</div>
            </div>
            <TicketaPanel
              event={current}
              onApplyProposals={(values) =>
                setApplied((prev) => ({ seq: (prev?.seq ?? 0) + 1, values }))
              }
              onLink={async (ticketaEventId) => {
                setTicketaError(false);
                try {
                  await saveEvent(current, {
                    ...current,
                    ticketa: { eventId: ticketaEventId, registeredCount: null, syncedAt: null },
                  });
                } catch {
                  setTicketaError(true);
                  throw new Error('link failed');
                }
              }}
            />
            <div className="grid min-w-0 gap-2">
              <h3 className="text-base">게시글</h3>
              <ScheduleTable
                event={current}
                onCreate={(input) => request.mutateAsync({ eventId: current.id, ...input })}
              />
            </div>
          </section>

          <section aria-labelledby="sec-meetings" className="grid gap-4 border-t border-line pt-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="sec-meetings">회의</h2>
              <Link
                href={`/meetings/new?eventId=${current.id}`}
                className={buttonVariants({ variant: 'outline', size: 'sm' })}
                data-plain
              >
                새 회의
              </Link>
            </div>
            {meetings.isError ? (
              <ErrorState
                title="회의를 불러오지 못했습니다."
                onRetry={() => window.location.reload()}
              />
            ) : meetings.isPending ? (
              <Skeleton lines={2} />
            ) : meetings.data.length ? (
              <ul className="border-b border-line">
                {meetings.data.map((m) => (
                  <li
                    key={m.id}
                    className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-t border-line py-3"
                  >
                    <time dateTime={m.heldAt} className="font-mono text-[13px] text-muted">
                      {stamp(m.heldAt)}
                    </time>
                    <Link href={`/meetings/${m.id}`}>{m.title}</Link>
                    {m.calendar?.status === 'created' && m.calendar.meetUrl && (
                      <a
                        href={m.calendar.meetUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[13px]"
                      >
                        Meet
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">이 행사에 연결한 회의가 없습니다.</p>
            )}
          </section>

          <section aria-labelledby="sec-ops" className="grid gap-4 border-t border-line pt-8">
            <h2 id="sec-ops">운영</h2>
            {ops.isError ? (
              <ErrorState
                title="운영 정보를 불러오지 못했습니다."
                onRetry={() => window.location.reload()}
              />
            ) : (
              <EventForm {...formProps('ops')} />
            )}
            <div className="mt-6 grid justify-items-start gap-2 border-t border-line pt-6">
              <h3 className="text-base">행사 삭제</h3>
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
            </div>
          </section>

          <section aria-labelledby="sec-retro" className="grid gap-4 border-t border-line pt-8">
            <h2 id="sec-retro">후기 재료</h2>
            <EventForm
              {...formProps('retro')}
              extra={({ sheetUrl, applySummary }) => (
                <SurveyImport
                  eventId={current.id}
                  sheetUrl={sheetUrl}
                  survey={survey.data ?? null}
                  onApplySummary={applySummary}
                />
              )}
            />
            <ReviewPhotoGrid eventId={current.id} />
            <ReviewPostAction
              event={current}
              onCreate={(input) => request.mutateAsync({ eventId: current.id, ...input })}
            />
          </section>

          <section aria-labelledby="sec-survey" className="grid gap-4 border-t border-line pt-8">
            <h2 id="sec-survey">만족도</h2>
            {surveyDashboard}
          </section>
        </SectionIndex>
      </div>
      <SaveBar />
    </SaveGroup>
  );
}
