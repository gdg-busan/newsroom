import { Check, CircleAlert, CircleDashed, Loader, Send, TriangleAlert, X } from 'lucide-react';
import { STATUS_STYLE, type StatusIcon, type StatusTone } from './tokens';

const ICONS: Record<StatusIcon, typeof Check> = {
  'circle-dashed': CircleDashed,
  'triangle-alert': TriangleAlert,
  check: Check,
  send: Send,
  x: X,
  'circle-alert': CircleAlert,
  loader: Loader,
};

/** 상태색 1px 테두리 + 아이콘 + 글자. 색만으로 상태를 말하지 않는다. */
export function StatusTag({ tone, label }: { tone: StatusTone; label: string }) {
  const { fg, bg, icon } = STATUS_STYLE[tone];
  const Icon = ICONS[icon];
  return (
    <span
      className="inline-flex h-6 shrink-0 items-center gap-1.5 rounded-[4px] border px-2 text-xs font-semibold whitespace-nowrap"
      style={{ color: fg, backgroundColor: bg, borderColor: fg }}
    >
      <Icon aria-hidden="true" className="size-3" strokeWidth={2} />
      {label}
    </span>
  );
}
