import { cn } from '@/shared/lib/utils';
import { Button } from './button';
import { ErrorText } from './error-text';

/** 무엇이 실패했는지 알리고, `onRetry`가 있으면 「다시 시도」를 둔다. */
export function ErrorState({
  title,
  onRetry,
  className,
}: {
  title: string;
  onRetry?: () => void;
  className?: string;
}) {
  return (
    <div role="alert" className={cn('grid justify-items-start gap-2', className)}>
      <ErrorText>{title}</ErrorText>
      {onRetry && (
        <Button type="button" variant="outline" size="sm" onClick={onRetry}>
          다시 시도
        </Button>
      )}
    </div>
  );
}
