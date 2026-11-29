'use client';

import { CheckIcon, ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/shared/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '@/shared/ui/dialog';

/**
 * 고른 사진 칸의 테두리. 파란 굵은 테두리와 옅은 덮개(`after`)로 검은 테두리보다 잘 보이게 한다(명세 §9).
 * 칸은 `relative`여야 덮개가 사진 위에 놓인다.
 */
export const pickedTileClass = (on: boolean) =>
  on
    ? 'border-4 border-focus after:pointer-events-none after:absolute after:inset-0 after:bg-ink/20'
    : 'border-2 border-line';

/** 고른 사진 왼쪽 위 배지. 흰 바탕에 파란 체크와 번호. 보조기술에는 칸 이름이 고른 상태를 알린다. */
export function PickedMark({ order }: { order: number }) {
  return (
    <span
      aria-hidden="true"
      className="absolute top-1.5 left-1.5 z-10 inline-flex items-center gap-0.5 rounded-[4px] border-2 border-focus bg-sheet px-1 text-sm font-semibold text-ink"
    >
      <CheckIcon className="size-4 text-focus" strokeWidth={3} />
      {order}
    </span>
  );
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 0부터. */
  index: number;
  total: number;
  name: string;
  picked: boolean;
  /** 고르지 않은 사진을 더 고를 수 있는지. 고른 사진은 늘 풀 수 있다. */
  canPick: boolean;
  onToggle: () => void;
  onMove: (index: number) => void;
  /** 큰 사진. 부르는 쪽이 주소를 정한다. */
  children: ReactNode;
};

/** 사진 한 장을 크게 보고 앞뒤로 넘기며 고르거나 푼다(명세 §9). */
/**
 * 막힌 단추는 `disabled` 대신 `aria-disabled`다. `disabled`가 되면 포커스가 대화상자 밖(`body`)으로 빠져
 * ←·→ 키를 받지 못한다(마지막 사진에서 「다음」).
 */
export function PhotoViewer({
  open,
  onOpenChange,
  index,
  total,
  name,
  picked,
  canPick,
  onToggle,
  onMove,
  children,
}: Props) {
  const hasPrev = index > 0;
  const hasNext = index < total - 1;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-3xl"
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' && hasPrev) onMove(index - 1);
          else if (e.key === 'ArrowRight' && hasNext) onMove(index + 1);
          else return;
          e.preventDefault();
        }}
      >
        <DialogTitle>{name}</DialogTitle>
        {/* 후기 사진은 모두 4:5다. 폭은 대화상자 폭과 화면 높이에 맞춘 폭 가운데 작은 쪽이다. 미리보기(작은 사진)도 같은 크기로 보인다. */}
        <div className="flex min-h-0 justify-center [&_img]:aspect-[4/5] [&_img]:h-auto [&_img]:w-[min(100%,calc((100dvh-12rem)*0.8))]">
          {children}
        </div>
        <DialogFooter className="items-center sm:justify-between">
          <div className="flex items-center justify-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-disabled={!hasPrev || undefined}
              onClick={() => hasPrev && onMove(index - 1)}
            >
              <ChevronLeftIcon aria-hidden="true" />
              이전
            </Button>
            <span className="min-w-14 text-center text-sm text-muted tabular-nums">
              {index + 1} / {total}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-disabled={!hasNext || undefined}
              onClick={() => hasNext && onMove(index + 1)}
            >
              다음
              <ChevronRightIcon aria-hidden="true" />
            </Button>
          </div>
          <Button
            type="button"
            variant={picked ? 'default' : 'outline'}
            aria-pressed={picked}
            aria-disabled={(!picked && !canPick) || undefined}
            onClick={() => (picked || canPick) && onToggle()}
          >
            {picked && <CheckIcon aria-hidden="true" />}
            {picked ? '고르기 풀기' : '고르기'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
