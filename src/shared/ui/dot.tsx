import { cn } from '@/shared/lib/utils';

/**
 * 색 점(회의 표시 등). 알약 모양을 막는 `rounded-full` 금지의 유일한 예외다.
 * 예외 목록은 `no-generic-styles.test.ts`에 있다.
 */
export function Dot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-block size-2.5 rounded-full', className)}
      style={{ backgroundColor: color }}
    />
  );
}
