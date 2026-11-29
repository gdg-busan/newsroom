import type { ScheduleRow } from '@/entities/event';

const WAITING: ReadonlySet<ScheduleRow['state']> = new Set(['planned', 'due', 'needsConfirm']);

/** 켜져 있고 아직 글이 없는 줄 중 오늘 이후 예정일이 가장 이른 줄. 머리의 「다음 게시」에 쓴다. */
export function nextPost(rows: ScheduleRow[], today: string): ScheduleRow | null {
  let best: ScheduleRow | null = null;
  for (const r of rows) {
    if (!r.enabled || !WAITING.has(r.state) || !r.dueDate || r.dueDate < today) continue;
    if (!best?.dueDate || r.dueDate < best.dueDate) best = r;
  }
  return best;
}
