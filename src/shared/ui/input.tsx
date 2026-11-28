import type * as React from 'react';
import { cn } from '@/shared/lib/utils';

function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'h-9 w-full min-w-0 rounded-[4px] border border-border bg-sheet px-3 text-[15px] text-ink transition-colors duration-100 file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted',
        'aria-invalid:border-2 aria-invalid:border-error',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
