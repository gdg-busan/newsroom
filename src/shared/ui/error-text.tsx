import { CircleAlert } from 'lucide-react';
import type * as React from 'react';
import { cn } from '@/shared/lib/utils';

/** 오류색 글자 + 아이콘. 색만으로 오류를 알리지 않는다. */
export function ErrorText({ className, children, ...props }: React.ComponentProps<'p'>) {
  return (
    <p className={cn('flex items-center gap-1.5 text-[13px] text-error', className)} {...props}>
      <CircleAlert aria-hidden="true" className="size-3.5 shrink-0" />
      {children}
    </p>
  );
}
