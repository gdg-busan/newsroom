const PREFIXES = {
  instagram: ['https://www.instagram.com/p/', 'https://www.instagram.com/reel/'],
  threads: ['https://www.threads.com/@', 'https://www.threads.net/@'],
};

/** 게시물 주소인지 본다. 프로필·홈 주소는 거부한다. */
export function isValidPostUrl(channel: 'instagram' | 'threads', url: string): boolean {
  if (!PREFIXES[channel].some((p) => url.startsWith(p))) return false;
  return channel === 'instagram' || url.includes('/post/');
}
