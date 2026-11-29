'use client';

import { useId, useState } from 'react';
import { type Post, type RevisionScope, regenerateBlockedReason } from '@/entities/post';
import { DEFAULT_LIMITS } from '@/entities/settings';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Textarea } from '@/shared/ui/textarea';
import { undoRevision } from '../api/undo-revision';
import { useRevisePost } from '../api/use-revise-post';

const RECENT = 5;

const toScope = (value: string): RevisionScope =>
  value.startsWith('slide:')
    ? { kind: 'slide', index: Number(value.slice(6)) }
    : ({ kind: value } as RevisionScope);

const scopeText = (scope: RevisionScope) =>
  ({
    all: '글 전체',
    slide: `카드 ${scope.kind === 'slide' ? scope.index + 1 : ''}`,
    caption: '캡션',
    threads: '스레드 본문',
  })[scope.kind];

const stamp = (iso: string) => `${seoulDate(iso).slice(5).replace('-', '.')} ${seoulTime(iso)}`;

export type RegenerateState = 'idle' | 'pending' | 'success' | { error: string };

/**
 * 범위를 고르고 지시를 적으면 Claude가 그 범위만 고친다. 직전 내용으로 한 번 되돌릴 수 있다.
 * `onRegenerate`가 있으면 「처음부터 다시 만들기」도 둔다.
 */
export function RevisePanel({
  post,
  bannedPhrases,
  maxChars = DEFAULT_LIMITS.reviseInstructionMaxChars,
  onRegenerate,
  regenerateState = 'idle',
}: {
  post: Post;
  bannedPhrases?: string[];
  /** 설정의 `reviseInstructionMaxChars`. */
  maxChars?: number;
  /** 없으면 「처음부터 다시 만들기」를 숨긴다. */
  onRegenerate?: () => void;
  regenerateState?: RegenerateState;
}) {
  const MAX = maxChars;
  const id = useId();
  const revise = useRevisePost(post.id);
  const [scope, setScope] = useState('all');
  const [instruction, setInstruction] = useState('');
  const [undo, setUndo] = useState<{ pending: boolean; notice: string; error: string }>({
    pending: false,
    notice: '',
    error: '',
  });
  const slides = post.content?.instagram.slides.length ?? 0;
  const locked = post.status === 'posted' || post.status === 'generating' || !post.content;
  const length = instruction.length;
  const empty = instruction.trim() === '';
  // 서버도 같은 이유로 막는다(409). 화면에서 먼저 알린다.
  const regenerateBlocked = regenerateBlockedReason(post);
  const canRegenerate = onRegenerate && post.status !== 'generating' && post.status !== 'posted';

  async function onUndo() {
    setUndo({ pending: true, notice: '', error: '' });
    try {
      await undoRevision(post, bannedPhrases);
      setUndo({ pending: false, notice: '이전 내용으로 되돌렸습니다', error: '' });
    } catch (e) {
      setUndo({
        pending: false,
        notice: '',
        error: e instanceof Error ? e.message : '되돌리지 못했습니다. 다시 시도해 주세요',
      });
    }
  }

  return (
    <Panel title="AI로 다시 쓰기">
      <div className="grid gap-4">
        <div className="grid gap-1.5">
          <Label htmlFor={`${id}-scope`}>수정 범위</Label>
          <Select value={scope} onValueChange={setScope} disabled={locked}>
            <SelectTrigger id={`${id}-scope`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">글 전체</SelectItem>
              {Array.from({ length: slides }, (_, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: 카드 번호가 곧 식별자다
                <SelectItem key={i} value={`slide:${i}`}>
                  카드 {i + 1}
                </SelectItem>
              ))}
              <SelectItem value="caption">캡션</SelectItem>
              <SelectItem value="threads">스레드 본문</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1.5">
          <div className="flex items-baseline justify-between">
            <Label htmlFor={`${id}-instruction`}>무엇을 바꿀까요</Label>
            <span
              id={`${id}-count`}
              className={`font-mono text-xs ${length > MAX ? 'text-error' : 'text-muted'}`}
            >
              {length} / {MAX}
            </span>
          </div>
          <Textarea
            id={`${id}-instruction`}
            rows={3}
            required
            value={instruction}
            readOnly={locked}
            aria-describedby={`${id}-count`}
            aria-invalid={length > MAX}
            onChange={(e) => setInstruction(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            disabled={locked || empty || length > MAX || revise.isPending}
            onClick={() =>
              revise.mutate(
                { scope: toScope(scope), instruction: instruction.trim() },
                { onSuccess: () => setInstruction('') },
              )
            }
          >
            AI로 다시 쓰기
          </Button>
          {post.previousContent && (
            <Button
              type="button"
              variant="outline"
              disabled={locked || undo.pending || revise.isPending}
              onClick={onUndo}
            >
              되돌리기
            </Button>
          )}
          {canRegenerate && (
            <Button
              type="button"
              variant="outline"
              aria-disabled={regenerateBlocked ? true : undefined}
              aria-describedby={regenerateBlocked ? `${id}-regenerate-blocked` : undefined}
              onClick={() => !regenerateBlocked && onRegenerate()}
            >
              처음부터 다시 만들기
            </Button>
          )}
        </div>
        {canRegenerate && regenerateBlocked && (
          <p id={`${id}-regenerate-blocked`} className="text-[13px] text-muted">
            {regenerateBlocked}
          </p>
        )}
        <div role="status" className="text-[13px] text-muted">
          {revise.isPending && '고치는 중입니다'}
          {revise.isSuccess && '수정을 반영했습니다'}
          {undo.notice}
          {regenerateState === 'pending' && '다시 만들고 있습니다'}
          {regenerateState === 'success' && '다시 만들기를 시작했습니다'}
        </div>
        <div role="alert">
          {revise.isError && <ErrorText>{revise.error.message}</ErrorText>}
          {undo.error && <ErrorText>{undo.error}</ErrorText>}
          {typeof regenerateState === 'object' && <ErrorText>{regenerateState.error}</ErrorText>}
        </div>
        {post.revisionLog.length > 0 && (
          <div className="grid gap-1.5">
            <h3 className="text-[15px] font-bold">최근 수정 요청</h3>
            <ul className="grid gap-1.5 text-[13px]">
              {post.revisionLog
                .slice(-RECENT)
                .reverse()
                .map((l) => (
                  <li key={`${l.at}:${l.instruction}`} className="grid gap-0.5">
                    <span className="font-mono text-muted">
                      {stamp(l.at)} · {l.by} · {scopeText(l.scope)}
                    </span>
                    <span className="break-words">{l.instruction}</span>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
    </Panel>
  );
}
