const PREFIXES = {
  instagram: ['https://www.instagram.com/p/', 'https://www.instagram.com/reel/'],
  threads: ['https://www.threads.com/@', 'https://www.threads.net/@'],
};

/** 게시물 주소인지 본다. 프로필·홈 주소는 거부한다. 앞뒤 공백은 무시한다. */
export function isValidPostUrl(channel: 'instagram' | 'threads', raw: string): boolean {
  const url = raw.trim();
  if (!PREFIXES[channel].some((p) => url.startsWith(p))) return false;
  if (channel === 'instagram') return true;
  try {
    return new URL(url).pathname.includes('/post/');
  } catch {
    return false;
  }
}
