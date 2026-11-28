import type { LucideIcon } from 'lucide-react';

/** `StatusTag`와 같은 모양의 중립 태그. 글의 상태가 아니라 종류(행사·회의 등)를 말한다. */
export function Tag({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <span className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[4px] border border-border bg-sheet px-2 text-xs font-semibold whitespace-nowrap text-ink">
      <Icon aria-hidden="true" className="size-3" strokeWidth={2} />
      {label}
    </span>
  );
}
