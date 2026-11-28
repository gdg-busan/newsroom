import { type EventPageProposals, parseEventPage } from '@/shared/lib/ticketa';

const MAX_REDIRECTS = 3;
const MAX_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 10_000;
const USER_AGENT = 'GDG-Busan-Newsroom/1.0 (+https://github.com/gdg-busan/newsroom)';

export class PrefillError extends Error {}

async function readCapped(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new PrefillError('page too large');
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * `canonicalUrl` 한 곳을 읽어 제안을 만든다. 리다이렉트는 `https://ticketa.co/` 안에서만 따른다.
 * 호출하는 쪽이 `parseTicketaUrl`로 만든 주소만 넘겨야 한다.
 */
export async function fetchPrefill(canonicalUrl: string): Promise<EventPageProposals> {
  let url = canonicalUrl;
  for (let hops = 0; hops <= MAX_REDIRECTS; hops += 1) {
    const res = await fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html' },
    });
    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      const next = location ? new URL(location, url) : null;
      if (
        !next ||
        next.protocol !== 'https:' ||
        next.hostname !== 'ticketa.co' ||
        next.port !== ''
      ) {
        throw new PrefillError('redirect outside ticketa.co');
      }
      url = next.href;
      continue;
    }
    if (!res.ok) throw new PrefillError(`status ${res.status}`);
    return parseEventPage(await readCapped(res), canonicalUrl);
  }
  throw new PrefillError('too many redirects');
}
