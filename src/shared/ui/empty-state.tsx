import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

/** 없는 것을 말하고 다음 행동을 건넨다. 목록·카드가 비었을 때 쓴다. */
export function EmptyState({
  title,
  description,
  action,
  className,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="status"
      className={cn(
        'grid justify-items-start gap-2 border border-dashed border-line p-4',
        className,
      )}
    >
      <p className="font-semibold">{title}</p>
      {description && <p className="text-sm text-muted">{description}</p>}
      {action}
    </div>
  );
}
