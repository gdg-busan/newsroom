'use client';

import { useQuery } from '@tanstack/react-query';
import { CircleDashed } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  computeSchedule,
  type Event,
  getEventOps,
  type PublicFieldKey,
  subscribeEvent,
} from '@/entities/event';
import { type Meeting, subscribeMeetings } from '@/entities/meeting';
import { type Post, stageLabel, subscribePosts } from '@/entities/post';
import { effectiveAutoSchedule, type Settings, subscribeSettings } from '@/entities/settings';
import { type Survey, subscribeSurvey } from '@/entities/survey';
import {
  countConfirmed,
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
import { isDateString, seoulDate, seoulDateLine, seoulTime, seoulToday } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { buttonVariants } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_COLOR_LABELS, EVENT_TONES } from '@/shared/ui/event-color';
import { Panel } from '@/shared/ui/panel';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { Skeleton } from '@/shared/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';
import { Tag } from '@/shared/ui/tag';
import { nextPost } from '../model/next-post';

const TABS = ['overview', 'posts', 'meetings', 'ops', 'review'] as const;
type TabValue = (typeof TABS)[number];
const isTab = (v: string | null): v is TabValue => TABS.includes(v as TabValue);
/** 저장 바 구성원(폼 구역)이 놓인 탭. */
const SECTION_TAB: Record<EventFormSection, TabValue> = {
  overview: 'overview',
  ops: 'ops',
  retro: 'review',
};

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
  // 「다음 게시」와 글 줄 수는 `ScheduleTable`과 같은 키로 읽어 캐시를 함께 쓴다.
  const settings = useFirestoreQuery<Settings>(['settings'], subscribeSettings);
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: id }], (onData, onError) =>
    subscribePosts({ eventId: id }, onData, onError),
  );
  const router = useRouter();
  const search = useSearchParams();
  const [tab, setTab] = useState<TabValue>(() => {
    const t = search.get('tab');
    return isTab(t) ? t : 'overview';
  });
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
  const today = seoulToday();

  // 구역의 값만 최신 행사 위에 얹어 저장한다. 다른 구역의 값은 구독으로 받은 지금 값을 그대로 쓴다.
  // 실패는 던져 저장 바가 알린다. 재확인 건수만 저장 바 안내로 돌려준다.
  const saveSection = async ({ ops: nextOps, review, ...patch }: EventFormPatch) => {
    const base = latest.current ?? current;
    // 폼은 후기 링크만 다룬다. 사진 카드 묶음(`review.photoCardSizes`)은 지금 값을 그대로 둔다.
    const next = { ...base, ...patch, review: { ...base.review, ...review } };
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

  const scheduleRows =
    settings.data !== undefined && posts.data
      ? computeSchedule(
          current,
          effectiveAutoSchedule(settings.data),
          today,
          new Set(posts.data.map((p) => p.id)),
        )
      : null;
  const next = scheduleRows && nextPost(scheduleRows, today);
  const { date, startTime, venue } = current.public;
  const when = isDateString(date.value)
    ? [
        seoulDateLine(new Date(`${date.value}T00:00:00+09:00`)),
        /^\d{2}:\d{2}$/.test(startTime.value) ? startTime.value : '',
      ]
        .filter(Boolean)
        .join(' ')
    : '';
  const meta = [
    when,
    venue.value.trim(),
    next?.dueDate &&
      `다음 게시 ${stageLabel(next.stage, next.day)} · ${next.dueDate.slice(5).replace('-', '.')}`,
  ].filter((m): m is string => !!m);
  const { confirmed, total } = countConfirmed(current.public);
  const changeTab = (value: string) => {
    setTab(value as TabValue);
    router.replace(`?tab=${value}`, { scroll: false });
  };
  // 비활성 탭도 그려 둔다. 탭을 오가도 쓰던 입력과 저장 바 구성원이 남는다.
  const panel = 'grid min-w-0 gap-6 data-[state=inactive]:hidden';

  return (
    <SaveGroup
      // 검사에 실패한 구역의 탭을 먼저 그려야 그 안의 필드로 포커스할 수 있다.
      onInvalid={(section) => flushSync(() => changeTab(SECTION_TAB[section as EventFormSection]))}
    >
      <div className="grid gap-6">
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
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="flex flex-wrap gap-x-2 text-sm text-muted">
              {meta.map((m, i) => (
                <span key={m} className="flex gap-x-2">
                  {i > 0 && <span aria-hidden="true">·</span>}
                  <span>{m}</span>
                </span>
              ))}
            </p>
            {confirmed < total && (
              <Tag icon={CircleDashed} label={`공개 정보 미확정 ${total - confirmed}`} />
            )}
          </div>
        </div>

        <Tabs value={tab} onValueChange={changeTab} className="gap-6">
          <TabsList>
            <TabsTrigger value="overview">개요</TabsTrigger>
            <TabsTrigger value="posts">
              일정·글{scheduleRows && <Count n={scheduleRows.length} />}
            </TabsTrigger>
            <TabsTrigger value="meetings">
              회의{meetings.data && <Count n={meetings.data.length} />}
            </TabsTrigger>
            <TabsTrigger value="ops">운영</TabsTrigger>
            <TabsTrigger value="review">후기</TabsTrigger>
          </TabsList>

          <TabsContent value="overview" forceMount className={panel}>
            <EventForm
              {...formProps('overview')}
              applyValues={applied}
              onApplied={(seq) => setApplied((a) => (a?.seq === seq ? null : a))}
            />
          </TabsContent>

          <TabsContent value="posts" forceMount className={panel}>
            <div className="rounded-lg border border-line bg-sheet p-6 max-sm:p-4">
              {/* 빈 알림이 탭의 grid 칸이 되어 간격을 만들지 않게 티켓타코 영역 안에 둔다. */}
              <div role="alert">{ticketaError && <ErrorText>{failed}</ErrorText>}</div>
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
            </div>
            <Panel title="게시글" className="min-w-0">
              <ScheduleTable
                event={current}
                onCreate={(input) => request.mutateAsync({ eventId: current.id, ...input })}
              />
            </Panel>
          </TabsContent>

          <TabsContent value="meetings" forceMount className={panel}>
            <Panel
              title="회의"
              actions={
                <Link
                  href={`/meetings/new?eventId=${current.id}`}
                  className={buttonVariants({ variant: 'outline', size: 'sm' })}
                  data-plain
                >
                  새 회의
                </Link>
              }
            >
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
            </Panel>
          </TabsContent>

          <TabsContent value="ops" forceMount className={panel}>
            {ops.isError ? (
              <ErrorState
                title="운영 정보를 불러오지 못했습니다."
                onRetry={() => window.location.reload()}
              />
            ) : (
              <EventForm {...formProps('ops')} />
            )}
            <Panel title="위험 구역">
              <div className="grid justify-items-start gap-3">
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
            </Panel>
          </TabsContent>

          <TabsContent value="review" forceMount className={panel}>
            <Panel title="후기 재료">
              <div className="grid gap-6">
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
                <ReviewPhotoGrid
                  eventId={current.id}
                  hasAlbum={current.review.albumUrl.trim() !== ''}
                  cardSizes={current.review.photoCardSizes}
                />
                <ReviewPostAction
                  event={current}
                  onCreate={(input) => request.mutateAsync({ eventId: current.id, ...input })}
                />
              </div>
            </Panel>
            <Panel title="만족도">{surveyDashboard}</Panel>
          </TabsContent>
        </Tabs>
      </div>
      <SaveBar />
    </SaveGroup>
  );
}

/** 탭 글자 뒤의 개수(보조색). 읽을 때 「회의 2」가 되도록 앞에 한 칸을 둔다. */
function Count({ n }: { n: number }) {
  return (
    <>
      {' '}
      <span className="font-normal text-muted tabular-nums">{n}</span>
    </>
  );
}
