'use client';

import { useState } from 'react';
import { type Post, type PostAction, regenerateBlockedReason } from '@/entities/post';
import { seoulDate, seoulDateTimeToIso, seoulTime } from '@/shared/lib/date';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { POST_ISSUES_ID } from './post-checks';

const REGENERATE_BLOCKED_ID = 'regenerate-blocked';

type Props = {
  post: Post;
  onAction: (action: PostAction) => Promise<void> | void;
  /** 없으면 「다시 만들기」를 숨긴다. */
  onRegenerate?: () => void;
  issuesId?: string;
  /** 두 플랫폼이 모두 Meta에 연결돼 있으면 「자동 발행」을 고를 수 있다. */
  autoPublishReady?: boolean;
};

/** 예약 일시, 발행 방식, 승인·승인 취소·반려·다시 만들기. */
export function ApprovalActions({
  post,
  onAction,
  onRegenerate,
  issuesId = POST_ISSUES_ID,
  autoPublishReady = false,
}: Props) {
  // 예약이 없으면 「새 글」에서 넣은 희망 시각을 채운다.
  const initial = post.scheduledAt ?? post.desiredAt;
  const [when, setWhen] = useState(initial ? `${seoulDate(initial)}T${seoulTime(initial)}` : '');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'manual' | 'auto'>('manual');
  const publishMode = autoPublishReady ? mode : 'manual';
  const { status } = post;
  const canApprove = status === 'draft' || status === 'needsRecheck';
  const blocked = post.issues.length > 0;
  // 서버도 같은 이유로 막는다(409). 화면에서 먼저 알린다.
  const regenerateBlocked = regenerateBlockedReason(post);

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
    if (!when) return setError('예약 일시를 입력해 주세요');
    const [date, time] = when.split('T');
    void run({
      type: 'approve',
      scheduledAt: seoulDateTimeToIso(date, time),
      publishMode,
    });
  }

  return (
    <div className="grid gap-2.5">
      {canApprove && (
        <>
          <Label htmlFor="post-when">예약 일시</Label>
          <Input
            id="post-when"
            type="datetime-local"
            value={when}
            onChange={(e) => setWhen(e.target.value)}
          />
          <fieldset className="grid gap-1.5">
            <legend className="mb-1 text-[13px] font-semibold">발행 방식</legend>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="radio"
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
                ? '예약 일시가 지나면 15분 안에 인스타그램과 스레드에 올립니다'
                : 'Meta 연결이 아직 없습니다. 개발 담당에게 알려 주세요'}
            </span>
          </fieldset>
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {canApprove && (
          <Button
            type="button"
            aria-disabled={blocked}
            aria-describedby={blocked ? issuesId : undefined}
            className={
              blocked ? 'cursor-not-allowed border-line bg-line text-muted hover:bg-line' : ''
            }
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
        {status !== 'posted' && status !== 'generating' && status !== 'rejected' && (
          <Button type="button" variant="destructive" onClick={() => run({ type: 'reject' })}>
            반려
          </Button>
        )}
        {onRegenerate && status !== 'generating' && status !== 'posted' && (
          <Button
            type="button"
            variant="outline"
            aria-disabled={regenerateBlocked ? true : undefined}
            aria-describedby={regenerateBlocked ? REGENERATE_BLOCKED_ID : undefined}
            onClick={() => !regenerateBlocked && onRegenerate()}
          >
            다시 만들기
          </Button>
        )}
      </div>
      {onRegenerate && regenerateBlocked && status !== 'posted' && (
        <p id={REGENERATE_BLOCKED_ID} className="text-[13px] text-muted">
          {regenerateBlocked}
        </p>
      )}
      {canApprove && blocked && (
        <p className="text-[13px] text-muted">검사 결과의 문제를 고치면 승인할 수 있습니다.</p>
      )}
      <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
    </div>
  );
}
