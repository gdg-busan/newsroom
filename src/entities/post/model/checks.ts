import type { PublicFieldKey } from '@/entities/event/@x/post';
import type { PostContent } from './schema';

type EventInfo = Partial<Record<PublicFieldKey, string>>;

export const DEFAULT_BANNED_PHRASES = [
  '결론적으로',
  '이를 통해',
  '정리하자면',
  '시사하는 바가 크다',
  '할 때입니다',
  '중요한 것은',
  '핵심은',
  '에 있어서',
  '게임 체인저',
  '혁신적인',
  '놀라운',
];

const FIRST_PERSON_MARKERS = ['해봤', '써봤', '만들어봤', '직접 해', '돌려봤'];
const MIN_ALT_LENGTH = 10;

// 한글이 오면 링크가 끝난 것으로 본다(`…/abc에서`). 끝의 문장부호도 뗀다.
const URL_RE = /https?:\/\/[^\s<>"'`()[\]{}ㄱ-ㆎ가-힣]+/gi;
const DATE_RE =
  /(\d{4})[-.](\d{1,2})[-.](\d{1,2})|(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일|(?<![\d./-])(\d{1,2})\/(\d{1,2})(?![\d/])/g;

/** 슬라이드 제목·본문, 캡션, 스레드 본문을 잇는다. `alt`는 뺀다. */
export function allText(c: PostContent): string {
  return [
    ...c.instagram.slides.flatMap((s) => [s.title, s.body]),
    c.instagram.caption,
    c.threads.text,
  ].join('\n');
}

/** 글에 들어간 금지 표현을 목록 순서대로 한 번씩 돌려준다. */
export function findBannedPhrases(text: string, phrases: string[]): string[] {
  const lower = text.toLowerCase();
  return phrases.filter((p) => p.trim() && lower.includes(p.toLowerCase()));
}

const extractUrls = (text: string) =>
  [...text.matchAll(URL_RE)].map((m) => m[0].replace(/[.,!?;:]+$/, ''));
const normalizeUrl = (url: string) => url.replace(/^http:\/\//i, 'https://').replace(/\/+$/, '');

export function findFactMismatches(text: string, info: EventInfo, allowedUrls: string[]): string[] {
  const issues: string[] = [];

  if (info.date) {
    const [year, month, day] = info.date.split('-').map(Number);
    // 링크 경로의 숫자(`/2026/11/22/`)를 날짜로 읽지 않도록 링크를 먼저 지운다.
    for (const m of text.replace(URL_RE, ' ').matchAll(DATE_RE)) {
      const y = m[1] ?? m[4];
      const mo = Number(m[2] ?? m[5] ?? m[7]);
      const d = Number(m[3] ?? m[6] ?? m[8]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
      if ((y && Number(y) !== year) || mo !== month || d !== day) {
        issues.push(`날짜 「${m[0].trim()}」가 확정 날짜 ${info.date}와 다릅니다`);
      }
    }
  }

  const allowed = new Set(
    [info.signupUrl, ...allowedUrls].filter((u): u is string => !!u).map(normalizeUrl),
  );
  for (const url of new Set(extractUrls(text))) {
    if (!allowed.has(normalizeUrl(url))) {
      issues.push(`링크 ${url}가 신청 링크나 출처에 없습니다`);
    }
  }
  return issues;
}

export function findUnbackedFirstPerson(text: string, operatorMemo: string): string[] {
  if (operatorMemo.trim()) return [];
  const found = FIRST_PERSON_MARKERS.filter((m) => text.includes(m));
  return found.length
    ? [`운영진 메모 없이 1인칭 경험을 썼습니다: ${found.map((m) => `「${m}」`).join(', ')}`]
    : [];
}

export function findMissingAlt(c: PostContent): string[] {
  return c.instagram.slides.flatMap((s, i) => {
    const alt = s.alt.trim();
    if (alt === s.title.trim()) return [`카드 ${i + 1}의 대체 텍스트가 제목과 같습니다`];
    if (alt.length < MIN_ALT_LENGTH)
      return [`카드 ${i + 1}의 대체 텍스트가 ${MIN_ALT_LENGTH}자보다 짧습니다`];
    return [];
  });
}

export function runChecks(
  c: PostContent,
  ctx: { info: EventInfo; sources: string[]; operatorMemo: string; bannedPhrases: string[] },
): string[] {
  const text = allText(c);
  const urls = extractUrls(text).map(normalizeUrl);
  const missingSource =
    ctx.sources.length > 0 && !ctx.sources.some((s) => urls.includes(normalizeUrl(s)));
  return [
    ...findBannedPhrases(text, ctx.bannedPhrases).map((p) => `금지 표현 「${p}」를 썼습니다`),
    ...findFactMismatches(text, ctx.info, ctx.sources),
    ...findUnbackedFirstPerson(text, ctx.operatorMemo),
    ...findMissingAlt(c),
    ...(missingSource ? ['원문 링크가 없습니다'] : []),
  ];
}
