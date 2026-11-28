import { seoulDate, seoulTime } from '@/shared/lib/date';

export type EventPageProposals = Partial<
  Record<'name' | 'date' | 'startTime' | 'venue' | 'signupUrl', string>
>;

const TICKETA_ID = /^[A-Za-z0-9_-]{1,64}$/;

/** `https://ticketa.co/e/{id}...`와 `/event/{id}...`만 받는다. 서버가 가져올 주소는 `canonicalUrl`뿐이다. */
export function parseTicketaUrl(input: string): { eventId: string; canonicalUrl: string } | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname !== 'ticketa.co' || url.port !== '') return null;
  const [kind, id] = url.pathname.split('/').filter(Boolean);
  if ((kind !== 'e' && kind !== 'event') || !id || !TICKETA_ID.test(id)) return null;
  return { eventId: id, canonicalUrl: `https://ticketa.co/event/${id}` };
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null;

function findEvent(node: unknown): Json | null {
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findEvent(item);
      if (found) return found;
    }
    return null;
  }
  if (!isObject(node)) return null;
  const type = node['@type'];
  if (type === 'Event' || (Array.isArray(type) && type.includes('Event'))) return node;
  return findEvent(node['@graph']);
}

function jsonLdEvent(html: string): Json | null {
  for (const m of html.matchAll(
    /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      const found = findEvent(JSON.parse(m[1]));
      if (found) return found;
    } catch {
      // 깨진 블록은 무시한다.
    }
  }
  return null;
}

function ogTitle(html: string): string | null {
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (!/property=["']og:title["']/i.test(tag[0])) continue;
    const content = tag[0].match(/content=(?:"([^"]*)"|'([^']*)')/i);
    const raw = content?.[1] ?? content?.[2];
    if (raw)
      return (
        raw
          .replace(/&amp;/g, '&')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'")
          .replace(/ \| 티켓타코$/, '')
          .trim() || null
      );
  }
  return null;
}

export function parseEventPage(html: string, canonicalUrl: string): EventPageProposals {
  const out: EventPageProposals = {};
  const event = jsonLdEvent(html);
  if (event) {
    if (typeof event.name === 'string' && event.name.trim()) out.name = event.name.trim();
    if (typeof event.startDate === 'string' && !Number.isNaN(Date.parse(event.startDate))) {
      out.date = seoulDate(event.startDate);
      // 날짜만 있는 값(시각 없음)에는 시작 시각을 만들지 않는다.
      if (event.startDate.includes('T')) out.startTime = seoulTime(event.startDate);
    }
    const venue = isObject(event.location) ? event.location.name : null;
    if (typeof venue === 'string' && venue.trim()) out.venue = venue.trim();
  } else {
    const name = ogTitle(html);
    if (name) out.name = name;
  }
  out.signupUrl = canonicalUrl;
  return out;
}
