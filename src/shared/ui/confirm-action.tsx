'use client';

import { type ComponentProps, useRef, useState } from 'react';
import { Button } from '@/shared/ui/button';

type Props = {
  /** 처음 보이는 버튼 글자. */
  label: string;
  /** 처음 버튼의 접근 가능한 이름. 같은 화면에 같은 글자의 버튼이 여럿일 때 구분한다. */
  triggerLabel?: string;
  confirmLabel?: string;
  onConfirm: () => Promise<void> | void;
  /** 실행할 수 없는 이유를 가리키는 id. 지정하면 처음 버튼은 `aria-disabled`가 되고 확인 단계로 가지 않는다. */
  blockedBy?: string;
  size?: ComponentProps<typeof Button>['size'];
  className?: string;
};

/**
 * 되돌릴 수 없는 동작의 2단계 확인. 같은 자리에서 「정말 …」·「취소」로 바뀌고,
 * 확인 단추로 포커스가 가며, Escape나 「취소」는 처음 버튼으로 포커스를 돌려준다.
 */
export function ConfirmAction({
  label,
  triggerLabel,
  confirmLabel = '정말 삭제',
  onConfirm,
  blockedBy,
  size = 'sm',
  className,
}: Props) {
  const [confirming, setConfirming] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  function cancel() {
    setConfirming(false);
    // 처음 버튼이 다시 그려진 뒤 포커스를 돌려준다.
    setTimeout(() => trigger.current?.focus(), 0);
  }

  async function confirm() {
    try {
      await onConfirm();
    } finally {
      setConfirming(false);
    }
  }

  if (!confirming) {
    return (
      <Button
        ref={trigger}
        type="button"
        variant="outline"
        size={size}
        className={className}
        aria-label={triggerLabel}
        aria-disabled={blockedBy ? true : undefined}
        aria-describedby={blockedBy}
        onClick={() => !blockedBy && setConfirming(true)}
      >
        {label}
      </Button>
    );
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: Escape는 안쪽 단추에 포커스가 있을 때 올라온 키 입력만 받는다.
    <span className="inline-flex flex-wrap gap-2" onKeyDown={(e) => e.key === 'Escape' && cancel()}>
      <Button type="button" variant="destructive" size={size} autoFocus onClick={confirm}>
        {confirmLabel}
      </Button>
      <Button type="button" variant="outline" size={size} onClick={cancel}>
        취소
      </Button>
    </span>
  );
}
