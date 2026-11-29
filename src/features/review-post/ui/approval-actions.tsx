'use client';

import { useRef, useState } from 'react';
import type { Post, PostAction } from '@/entities/post';
import { seoulDate, seoulDateTimeToIso, seoulTime } from '@/shared/lib/date';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { POST_ISSUES_ID } from './post-checks';

/** 예약 일시 입력과 승인·반려 버튼 줄의 id. 다른 곳에서 이리로 포커스를 옮길 때 쓴다. */
export const APPROVAL_WHEN_ID = 'post-when';
export const APPROVAL_ACTIONS_ID = 'approval-actions';

/** 이 상태에서 승인·승인 취소·반려 버튼 줄을 그리는지. */
export const hasApprovalActions = (status: Post['status']) =>
  status !== 'posted' && status !== 'generating' && status !== 'rejected';
/** 이 상태에서 「승인」 버튼을 그리는지. */
export const canApprove = (status: Post['status']) =>
  status === 'draft' || status === 'needsRecheck';

type Props = {
  post: Post;
  onAction: (action: PostAction) => Promise<void> | void;
  issuesId?: string;
  /** 두 플랫폼이 모두 Meta에 연결돼 있으면 「자동 발행」을 고를 수 있다. */
  autoPublishReady?: boolean;
  /** 승인·반려 버튼 줄에 붙는 클래스(좁은 화면의 아래 고정 바 등). */
  actionsClassName?: string;
};

/** 예약 일시, 발행 방식, 승인·승인 취소·반려. */
export function ApprovalActions({
  post,
  onAction,
  issuesId = POST_ISSUES_ID,
  autoPublishReady = false,
  actionsClassName,
}: Props) {
  // 예약이 없으면 「새 글」에서 넣은 희망 시각을 채운다.
  const initial = post.scheduledAt ?? post.desiredAt;
  const [when, setWhen] = useState(initial ? `${seoulDate(initial)}T${seoulTime(initial)}` : '');
  const [error, setError] = useState('');
  const whenRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const publishMode = autoPublishReady ? mode : 'manual';
  const { status } = post;
  const approvable = canApprove(status);
  const blocked = post.issues.length > 0;
  // 반려는 버튼 줄이 있는 모든 상태에서 보인다.
  const canReject = hasApprovalActions(status);

  async function run(action: PostAction) {
    setError('');
    try {
      await onAction(action);
    } catch (e) {
      setError(e instanceof Error ? e.message : '처리하지 못했습니다. 다시 시도해 주세요');
    }
  }

  function approve() {
    if (blocked) return;
    if (!when) {
      setError('예약 일시를 입력해 주세요');
      // 좁은 화면의 아래 고정 바에 가리지 않게 입력으로 옮긴다(scroll-padding이 바 높이만큼 띄운다).
      whenRef.current?.focus();
      return;
    }
    const [date, time] = when.split('T');
    void run({
      type: 'approve',
      scheduledAt: seoulDateTimeToIso(date, time),
      publishMode,
    });
  }

  return (
    <div className="grid gap-2.5">
      {approvable && (
        <>
          <Label htmlFor={APPROVAL_WHEN_ID}>예약 일시</Label>
          <Input
            ref={whenRef}
            id={APPROVAL_WHEN_ID}
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-[13px] font-semibold">발행 방식</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                className="size-[18px] accent-ink"
                name="publish-mode"
                value="manual"
                checked={publishMode === 'manual'}
                onChange={() => setMode('manual')}
              />
              직접 올리기
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                className="size-[18px] accent-ink"
                name="publish-mode"
                value="auto"
                checked={publishMode === 'auto'}
                disabled={!autoPublishReady}
                aria-describedby="publish-auto-help"
                onChange={() => setMode('auto')}
              />
              자동 발행
            </label>
            <span id="publish-auto-help" className="text-[13px] text-muted">
              {autoPublishReady
                ? '예약 일시가 되면 다음 자동 발행 작업에서 인스타그램과 스레드에 올립니다'
                : 'Meta 연결이 아직 없습니다. 개발 담당에게 알려 주세요'}
            </span>
          </fieldset>
        </>
      )}
      {/* 누를 버튼이 없으면 빈 고정 바가 남지 않게 줄을 그리지 않는다. */}
      {hasApprovalActions(status) && (
        <div id={APPROVAL_ACTIONS_ID} className={cn('flex flex-wrap gap-2', actionsClassName)}>
          {approvable && (
            <Button
              type="button"
              aria-disabled={blocked}
              aria-describedby={blocked ? issuesId : undefined}
              onClick={approve}
            >
              승인
            </Button>
          )}
          {status === 'approved' && (
            <Button type="button" variant="outline" onClick={() => run({ type: 'unapprove' })}>
              승인 취소
            </Button>
          )}
          {canReject && (
            <Button type="button" variant="outline" onClick={() => run({ type: 'reject' })}>
              반려
            </Button>
          )}
        </div>
      )}
      {approvable && blocked && (
        <p className="text-[13px] text-muted">검사 결과의 문제를 고치면 승인할 수 있습니다.</p>
      )}
      <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
    </div>
  );
}
