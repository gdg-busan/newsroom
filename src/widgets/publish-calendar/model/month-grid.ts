import type { Event } from '@/entities/event';
import type { Meeting } from '@/entities/meeting';
import type { Post } from '@/entities/post';
import { isDateString, seoulDate } from '@/shared/lib/date';

export type Cell = {
  date: string;
  inMonth: boolean;
  posts: Post[];
  events: Event[];
  meetings: Meeting[];
};

const DAY_MS = 86_400_000;
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
/** 월요일이 0. */
const weekday = (ms: number) => (new Date(ms).getUTCDay() + 6) % 7;

function groupBy<T>(items: T[], dateOf: (item: T) => string | undefined) {
  const map = new Map<string, T[]>();
  for (const item of items) {
    const date = dateOf(item);
    if (date) map.set(date, [...(map.get(date) ?? []), item]);
  }
  return map;
}

/**
 * 월요일에 시작하는 주 단위 행. 글은 `scheduledAt`(없으면 `createdAt`), 회의는 `heldAt`의 서울 날짜 칸에,
 * 행사는 확정한 날짜 칸에 놓는다.
 */
export function monthGrid(
  month: string,
  posts: Post[],
  extra: { events?: Event[]; meetings?: Meeting[] } = {},
): Cell[][] {
  const first = utc(`${month}-01`);
  const next = new Date(first);
  next.setUTCMonth(next.getUTCMonth() + 1);
  const last = next.getTime() - DAY_MS;
  const start = first - weekday(first) * DAY_MS;
  const end = last + (6 - weekday(last)) * DAY_MS;

  const byDate = new Map<string, Post[]>();
  const when = (p: Post) => Date.parse(p.scheduledAt ?? p.createdAt);
  for (const p of [...posts].sort((a, b) => when(a) - when(b) || a.id.localeCompare(b.id))) {
    const date = seoulDate(p.scheduledAt ?? p.createdAt);
    byDate.set(date, [...(byDate.get(date) ?? []), p]);
  }
  const eventsByDate = groupBy(extra.events ?? [], (e) =>
    isDateString(e.public.date.value) ? e.public.date.value : undefined,
  );
  const meetingsByDate = groupBy(
    [...(extra.meetings ?? [])].sort((a, b) => a.heldAt.localeCompare(b.heldAt)),
    (m) => seoulDate(m.heldAt),
  );
  const rows: Cell[][] = [];
  for (let ms = start; ms <= end; ms += 7 * DAY_MS) {
    rows.push(
      Array.from({ length: 7 }, (_, i) => {
        const date = ymd(ms + i * DAY_MS);
        return {
          date,
          inMonth: date.startsWith(month),
          posts: byDate.get(date) ?? [],
          events: eventsByDate.get(date) ?? [],
          meetings: meetingsByDate.get(date) ?? [],
        };
      }),
    );
  }
  return rows;
}

export function shiftMonth(month: string, delta: number): string {
  const d = new Date(utc(`${month}-01`));
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 7);
}

/**
 * 표가 덮는 날짜 범위를 하루씩 넉넉히 잡은 조회 범위(`YYYY-MM-DD`, `to`는 포함하지 않음).
 * 저장된 시각의 UTC 오프셋이 달라도 표 안의 글이 빠지지 않게 한다.
 */
export function monthQueryRange(month: string): { from: string; to: string } {
  const grid = monthGrid(month, []);
  return {
    from: ymd(utc(grid[0][0].date) - DAY_MS),
    to: ymd(utc(grid[grid.length - 1][6].date) + 2 * DAY_MS),
  };
}
