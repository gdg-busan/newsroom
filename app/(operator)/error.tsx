'use client';

import { ErrorState } from '@/shared/ui/error-state';

export default function OperatorError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="grid max-w-xl gap-4">
      <h1>화면을 불러오지 못했습니다</h1>
      <ErrorState title="문제가 생겨 화면을 그리지 못했습니다." onRetry={reset} />
    </div>
  );
}
