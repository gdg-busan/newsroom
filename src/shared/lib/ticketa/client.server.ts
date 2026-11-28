export const TICKETA_BASE = 'https://api.ticketa.co/v1';

/**
 * API 응답 필드 이름. 문서(https://business.ticketa.co/developer/references/api)는 목록의
 * 페이지 필드를 `has_more`·`next_cursor`로 밝히지만 항목 배열의 키는 확인하지 못해 `data`로 가정했다(미확인).
 * 실제 응답과 다르면 여기만 고친다.
 */
const FIELDS = {
  items: 'data',
  hasMore: 'has_more',
  nextCursor: 'next_cursor',
  id: 'id',
  title: 'title',
  startAt: 'start_at',
  ticketStatus: 'status',
} as const;
const CANCELED = 'canceled';
const PAGE_SIZE = 100;
const MAX_PAGES = 200;
const MAX_RETRY_AFTER_SECONDS = 60;

export class TicketaError extends Error {
  constructor(readonly status: number) {
    super(`ticketa ${status}`);
    this.name = 'TicketaError';
  }
}

type Deps = {
  apiKey: string;
  fetch: typeof fetch;
  /** 429 대기. 테스트에서 바꾼다. */
  sleep?: (ms: number) => Promise<void>;
};

export function createTicketaClient({
  apiKey,
  fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}: Deps) {
  async function get(
    path: string,
    params: Record<string, string>,
  ): Promise<Record<string, unknown>> {
    const url = `${TICKETA_BASE}${path}?${new URLSearchParams(params)}`;
    const request = () =>
      fetch(url, { headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' } });
    let res = await request();
    if (res.status === 429) {
      const seconds = Number(res.headers.get('Retry-After'));
      await sleep(
        (Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, MAX_RETRY_AFTER_SECONDS) : 1) *
          1000,
      );
      res = await request();
    }
    if (!res.ok) throw new TicketaError(res.status);
    return (await res.json()) as Record<string, unknown>;
  }

  /** 모든 페이지의 항목을 `visit`에 넘긴다. 항목은 모아 두지 않는다. */
  async function eachItem(path: string, visit: (item: Record<string, unknown>) => void) {
    let cursor: string | undefined;
    const seen = new Set<string>();
    let pages = 0;
    do {
      // 서버가 같은 cursor를 되풀이하거나 끝없이 이어 줘도 멈춘다. 상태 코드가 없는 응답 이상이라 0을 쓴다.
      if (pages >= MAX_PAGES) throw new TicketaError(0);
      pages += 1;
      if (cursor) seen.add(cursor);
      const page = await get(path, { limit: String(PAGE_SIZE), ...(cursor && { cursor }) });
      const items = page[FIELDS.items];
      if (Array.isArray(items)) for (const item of items) visit(item as Record<string, unknown>);
      const next = page[FIELDS.nextCursor];
      cursor = page[FIELDS.hasMore] === true && typeof next === 'string' ? next : undefined;
      if (cursor && seen.has(cursor)) throw new TicketaError(0);
    } while (cursor);
  }

  return {
    async listEvents(): Promise<{ id: string; title: string; startAt: string }[]> {
      const events: { id: string; title: string; startAt: string }[] = [];
      await eachItem('/events', (e) =>
        events.push({
          id: String(e[FIELDS.id]),
          title: String(e[FIELDS.title] ?? ''),
          startAt: String(e[FIELDS.startAt] ?? ''),
        }),
      );
      return events;
    },
    /** 취소되지 않은 티켓 수. 티켓 본문(참가자 정보)은 세기만 하고 버린다. */
    async countActiveTickets(eventId: string): Promise<number> {
      let count = 0;
      await eachItem(`/events/${encodeURIComponent(eventId)}/tickets`, (t) => {
        if (t[FIELDS.ticketStatus] !== CANCELED) count += 1;
      });
      return count;
    },
  };
}
