import type * as React from 'react';
import { cn } from '@/shared/lib/utils';

function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex field-sizing-content min-h-20 w-full rounded-[4px] border border-border bg-sheet px-3 py-2 text-[15px] text-ink transition-colors duration-100 placeholder:text-muted read-only:bg-paper disabled:cursor-not-allowed disabled:bg-paper disabled:text-muted aria-invalid:border-2 aria-invalid:border-error',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
