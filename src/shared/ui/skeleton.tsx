'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/shared/lib/utils';

/** 이보다 빨리 끝나는 로딩은 자리 표시를 그리지 않아 깜빡이지 않게 한다. */
export const SKELETON_DELAY_MS = 300;

/**
 * 불러오는 동안의 자리 표시. 스크린 리더에는 「불러오는 중입니다」만 읽히고(`role="status"`),
 * 막대는 0.3초 뒤에 나타나 `prefers-reduced-motion`에서는 움직이지 않는다.
 */
export function Skeleton({
  lines = 3,
  className,
  label = '불러오는 중입니다',
}: {
  lines?: number;
  className?: string;
  label?: string;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), SKELETON_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div role="status" className={className} style={{ minHeight: `${lines * 1.75 - 0.75}rem` }}>
      <span className="sr-only">{label}</span>
      {shown && (
        <div aria-hidden="true" className="grid gap-3">
          {Array.from({ length: lines }, (_, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: 고정 개수의 장식 막대다.
              key={i}
              className={cn(
                'h-4 rounded-sm bg-line motion-safe:animate-pulse',
                i === lines - 1 && lines > 1 && 'w-2/3',
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
