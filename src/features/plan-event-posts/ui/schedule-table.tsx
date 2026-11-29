'use client';

import Link from 'next/link';
import { type FormEvent, useRef, useState } from 'react';
import {
  addCountdownDay,
  COUNTDOWN_DAY_BOUNDS,
  computeSchedule,
  type Event,
  type EventSchedule,
  type OffsetStage,
  type RowKey,
  removeCountdownDay,
  resetRowDueDate,
  type ScheduleRow,
  type ScheduleState,
  saveSchedule,
  setRowDueDate,
  setRowEnabled,
} from '@/entities/event';
import {
  isStaleGeneration,
  type Post,
  PostStatusTag,
  regenerateBlockedReason,
  stageLabel,
  subscribePosts,
} from '@/entities/post';
import { type ReviewPhoto, subscribePhotos } from '@/entities/review-photo';
import {
  COUNTDOWN_MAX_ITEMS,
  effectiveAutoSchedule,
  effectiveLimits,
  type Settings,
  subscribeSettings,
} from '@/entities/settings';
import { isDateString, seoulDateTimeToIso, seoulToday } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Skeleton } from '@/shared/ui/skeleton';
import { StatusTag } from '@/shared/ui/status-tag';
import { Textarea } from '@/shared/ui/textarea';
import type { StatusTone } from '@/shared/ui/tokens';
import { awaitingPhotos } from '../model/awaiting-photos';

const STATE_TAGS: Record<Exclude<ScheduleState, 'exists'>, { label: string; tone: StatusTone }> = {
  planned: { label: '예정', tone: 'draft' },
  due: { label: '곧 생성', tone: 'generating' },
  past: { label: '지남', tone: 'rejected' },
  needsConfirm: { label: '확정 필요', tone: 'needsRecheck' },
};

export type CreateRequest = RowKey & {
  postId: string;
  /** 글이 없을 때 만드는 요청. 그사이 글이 생겼으면 409로 막는다. */
  onlyIfMissing?: true;
  scheduledAt?: string;
  operatorMemo: string;
};

/** 다시 만들 수 없는 이유. 없으면 `null`. 서버(`markGenerating`)도 같은 조건으로 막는다. */
function blockedReason(post: Post, now: number): string | null {
  const reason = regenerateBlockedReason(post, now);
  if (reason) return reason;
  if (post.status === 'generating' && !isStaleGeneration(post, now)) return '글을 만드는 중입니다';
  return null;
}

/**
 * 행사 상세의 「게시글」. 단계·D-값마다 한 줄이고 예정일·상태·켜기·만들기를 한곳에서 다룬다.
 * 켜기·예정일·D-값은 바로 저장한다. 「지금 만들기」는 지난 단계에도 쓸 수 있고, 글이 있으면 「다시 만들기」를 한 번 더 확인한다.
 * 생성 요청은 위 계층이 `onCreate`로 넘긴다.
 */
export function ScheduleTable({
  event,
  onCreate,
}: {
  event: Event;
  onCreate: (request: CreateRequest) => Promise<unknown>;
}) {
  const settings = useFirestoreQuery<Settings>(['settings'], subscribeSettings);
  const posts = useFirestoreQuery<Post[]>(['posts', { eventId: event.id }], (onData, onError) =>
    subscribePosts({ eventId: event.id }, onData, onError),
  );
  // 사진 격자(`ReviewPhotoGrid`)와 같은 키라 같은 화면에서 캐시를 함께 쓴다.
  const photos = useFirestoreQuery<ReviewPhoto[]>(
    ['events', event.id, 'photos'],
    (onData, onError) => subscribePhotos(event.id, onData, onError),
  );
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [memos, setMemos] = useState<Record<string, string>>({});
  const [newDay, setNewDay] = useState('');
  const triggers = useRef(new Map<string, HTMLButtonElement | null>());

  if (settings.isError || posts.isError)
    return <ErrorText role="alert">게시글을 불러오지 못했습니다.</ErrorText>;
  if (settings.isPending || posts.isPending || photos.isPending) return <Skeleton lines={6} />;

  const auto = effectiveAutoSchedule(settings.data);
  const { memoMaxChars } = effectiveLimits(settings.data);
  const today = seoulToday();
  const now = Date.now();
  const byId = new Map(posts.data.map((p) => [p.id, p]));
  // 사진을 읽지 못하면 사진을 기다리지 않는 것으로 본다. 사진 격자가 오류를 따로 보인다.
  const rows = computeSchedule(event, auto, today, new Set(byId.keys()), {
    awaitingPhotos: !!photos.data && awaitingPhotos(event, photos.data),
  });
  const label = (r: RowKey) => stageLabel(r.stage, r.day);
  const countdownDays = rows.flatMap((r) => (r.stage === 'countdown' && r.day ? [r.day] : []));

  async function run(name: string, action: () => Promise<unknown>, done: string) {
    setStatus('');
    setError('');
    setBusy(name);
    try {
      await action();
      setStatus(done);
      return true;
    } catch (e) {
      setError(`${name}: ${e instanceof Error && e.message ? e.message : '저장하지 못했습니다'}`);
      return false;
    } finally {
      setBusy(null);
    }
  }

  const save = (name: string, next: EventSchedule, done: string) =>
    run(name, () => saveSchedule(event.id, next), done);

  const changeDate = (row: ScheduleRow, value: string) => {
    if (!isDateString(value) || value === row.dueDate) return;
    const next = setRowDueDate(event, auto, row, value);
    if (!next) {
      setError(
        `${label(row)}: 카운트다운은 행사 1~60일 전이고 다른 D-값과 겹치지 않는 날로 정해 주세요`,
      );
      return;
    }
    void save(label(row), next, `${label(row)} 예정일을 바꿨습니다`);
  };

  const closeExpander = (postId: string) => {
    setOpen(null);
    setTimeout(() => triggers.current.get(postId)?.focus(), 0);
  };

  async function create(row: ScheduleRow, post: Post | undefined) {
    const name = label(row);
    const memo = memos[row.postId] ?? post?.operatorMemo ?? '';
    const future = !post && row.dueDate && row.dueDate > today;
    const ok = await run(
      name,
      () =>
        onCreate({
          stage: row.stage,
          day: row.day,
          postId: row.postId,
          operatorMemo: memo,
          ...(!post && { onlyIfMissing: true as const }),
          ...(future &&
            row.dueDate && { scheduledAt: seoulDateTimeToIso(row.dueDate, auto.publishTime) }),
        }),
      `${name} 초안을 만들기 시작했습니다`,
    );
    if (ok) closeExpander(row.postId);
  }

  const [dMin, dMax] = COUNTDOWN_DAY_BOUNDS;
  const addDay = (e: FormEvent) => {
    e.preventDefault();
    const next = addCountdownDay(event, auto, Number(newDay));
    if (!next) {
      setError(
        `카운트다운: D-값은 ${dMin}~${dMax} 사이의 정수이고, 겹치지 않게 ${COUNTDOWN_MAX_ITEMS}개까지 둘 수 있습니다`,
      );
      return;
    }
    void save('카운트다운', next, `카운트다운 D-${newDay}를 더했습니다`).then(
      (ok) => ok && setNewDay(''),
    );
  };

  const CELL = 'py-2.5 pr-3 max-sm:p-0';

  return (
    <div className="grid gap-4">
      <p className="max-w-prose text-[13px] text-muted">
        켠 단계는 예정일 {auto.draftLeadDays}일 전에 초안을 만듭니다. 게시는 승인한 뒤에만 합니다.
      </p>
      {/* `relative`: 좁은 화면에서 숨긴 머리글(`sr-only`, absolute)이 표 밖 기준으로 놓이지 않게 한다. */}
      <table className="relative w-full text-sm max-sm:block">
        <thead className="max-sm:sr-only">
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
        <tbody className="max-sm:block">
          {rows.map((row) => {
            const name = label(row);
            const post = byId.get(row.postId);
            const blocked = post ? blockedReason(post, now) : null;
            const rowBusy = busy === name;
            const expanded = open === row.postId;
            const memoId = `memo-${row.postId}`;
            const blockedId = `blocked-${row.postId}`;
            return [
              <tr
                key={row.postId}
                className="border-t border-line align-middle max-sm:grid max-sm:grid-cols-[1fr_auto_auto] max-sm:items-center max-sm:gap-x-3 max-sm:gap-y-2 max-sm:py-3"
              >
                <th scope="row" className={`${CELL} text-left font-semibold max-sm:col-span-2`}>
                  {post ? (
                    <Link href={`/posts/${post.id}`} aria-label={`${name} 글 보기`}>
                      {name}
                    </Link>
                  ) : (
                    name
                  )}
                </th>
                <td className={CELL}>
                  <div className="grid justify-items-start gap-1">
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
                    {row.custom && row.stage !== 'countdown' && (
                      <Button
                        type="button"
                        variant="link"
                        size="xs"
                        className="px-0"
                        aria-label={`${name} 예정일 자동 계산으로 되돌리기`}
                        disabled={rowBusy}
                        onClick={() =>
                          save(
                            name,
                            resetRowDueDate(event, auto, row.stage as OffsetStage),
                            `${name} 예정일을 자동 계산으로 되돌렸습니다`,
                          )
                        }
                      >
                        자동 계산으로 되돌리기
                      </Button>
                    )}
                  </div>
                </td>
                <td className={CELL}>
                  <div className="grid justify-items-start gap-1">
                    {post ? (
                      <PostStatusTag status={post.status} />
                    ) : (
                      <StatusTag {...STATE_TAGS[row.state as keyof typeof STATE_TAGS]} />
                    )}
                    {post?.status === 'failed' && post.error && <ErrorText>{post.error}</ErrorText>}
                    {post && isStaleGeneration(post, now) && (
                      <span className="text-[13px] text-muted">작업이 멈춘 것 같습니다</span>
                    )}
                  </div>
                </td>
                <td className={CELL}>
                  <label className="flex items-center gap-1.5 text-[13px]">
                    <input
                      type="checkbox"
                      className="size-[18px] accent-ink"
                      aria-label={`${name} 켜기`}
                      checked={row.enabled}
                      disabled={rowBusy}
                      onChange={(e) => {
                        const on = e.target.checked;
                        void save(
                          name,
                          setRowEnabled(event, auto, row, on),
                          `${name} 단계를 ${on ? '켰습니다' : '껐습니다'}`,
                        );
                      }}
                    />
                    <span aria-hidden="true" className="sm:sr-only">
                      켜기
                    </span>
                  </label>
                </td>
                <td className={`${CELL} text-right max-sm:pr-0`}>
                  <Button
                    ref={(el) => {
                      triggers.current.set(row.postId, el);
                    }}
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`${name} ${post ? '다시 만들기' : '지금 만들기'}`}
                    aria-expanded={expanded}
                    aria-controls={expanded ? `panel-${row.postId}` : undefined}
                    aria-disabled={blocked ? true : undefined}
                    aria-describedby={blocked ? blockedId : undefined}
                    disabled={rowBusy}
                    onClick={() => !blocked && setOpen(expanded ? null : row.postId)}
                  >
                    {post ? '다시 만들기' : '지금 만들기'}
                  </Button>
                  {blocked && (
                    <p id={blockedId} className="mt-1 text-[13px] text-muted">
                      {blocked}
                    </p>
                  )}
                </td>
              </tr>,
              expanded && (
                <tr key={`${row.postId}-panel`} className="max-sm:block">
                  <td colSpan={5} className="pb-4 max-sm:block">
                    {/* biome-ignore lint/a11y/noStaticElementInteractions: Escape는 안쪽 입력·단추에서 올라온 키만 받는다. */}
                    <div
                      id={`panel-${row.postId}`}
                      className="grid gap-2 rounded-[4px] border border-line bg-sheet p-3"
                      onKeyDown={(e) => e.key === 'Escape' && closeExpander(row.postId)}
                    >
                      <Label htmlFor={memoId}>{name} 운영진 메모(선택)</Label>
                      <Textarea
                        id={memoId}
                        // 펼친 자리의 첫 입력으로 포커스를 옮긴다.
                        autoFocus
                        maxLength={memoMaxChars}
                        value={memos[row.postId] ?? post?.operatorMemo ?? ''}
                        onChange={(e) => setMemos((m) => ({ ...m, [row.postId]: e.target.value }))}
                      />
                      {post && (
                        <p className="text-[13px] text-muted">
                          {post.status === 'approved'
                            ? '승인을 취소하고 다시 만듭니다. 새 초안은 다시 승인해야 게시됩니다.'
                            : '지금 글을 새로 만든 내용으로 바꿉니다.'}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-2">
                        {post ? (
                          <ConfirmAction
                            label="다시 만들기"
                            triggerLabel={`${name} 다시 만들기 시작`}
                            confirmLabel="정말 다시 만들기"
                            onConfirm={() => create(row, post)}
                          />
                        ) : (
                          <Button
                            type="button"
                            size="sm"
                            disabled={rowBusy}
                            onClick={() => create(row, post)}
                          >
                            만들기 시작
                          </Button>
                        )}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => closeExpander(row.postId)}
                        >
                          닫기
                        </Button>
                      </div>
                    </div>
                  </td>
                </tr>
              ),
            ];
          })}
        </tbody>
      </table>

      <form onSubmit={addDay} noValidate className="grid gap-2" aria-labelledby="countdown-days">
        <h3 id="countdown-days" className="text-sm">
          카운트다운 D-값
        </h3>
        <ul className="flex flex-wrap gap-2">
          {countdownDays.map((day) => (
            <li
              key={day}
              className="inline-flex items-center gap-1 rounded-[4px] border border-line bg-sheet pl-2 text-[13px]"
            >
              D-{day}
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-label={`카운트다운 D-${day} 빼기`}
                disabled={busy !== null}
                onClick={() =>
                  save(
                    '카운트다운',
                    removeCountdownDay(event, auto, day),
                    `카운트다운 D-${day}를 뺐습니다`,
                  )
                }
              >
                빼기
              </Button>
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap items-center gap-2">
          <Label htmlFor="countdown-new-day">더할 D-값</Label>
          <Input
            id="countdown-new-day"
            type="number"
            inputMode="numeric"
            min={dMin}
            max={dMax}
            className="w-24"
            value={newDay}
            onChange={(e) => setNewDay(e.target.value)}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={busy !== null || !newDay || countdownDays.length >= COUNTDOWN_MAX_ITEMS}
          >
            D-값 더하기
          </Button>
        </div>
      </form>

      <p role="status" className="text-[13px] text-muted">
        {status}
      </p>
      <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
    </div>
  );
}
