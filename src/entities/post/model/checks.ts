import type { PublicFieldKey } from '@/entities/event/@x/post';
import { objectParticle } from '@/shared/lib/utils';
import type { CardLayout } from './card-layout';
import {
  bodyParagraphCount,
  CAPTION_MAX,
  type PostContent,
  SLIDE_BODY_MAX,
  SLIDE_BODY_MAX_PARAGRAPHS,
  SLIDE_TITLE_MAX,
  THREADS_MAX,
} from './schema';
import { DEFAULT_MAX_EMOJI, findVoiceIssues } from './voice-checks';

type EventInfo = Partial<Record<PublicFieldKey, string>>;

export const DEFAULT_BANNED_PHRASES = [
  '시사하는 바가 크다',
  '할 때입니다',
  '게임 체인저',
  '혁신적인',
  '놀라운',
];

// 경험을 주장하는 과거형만 본다. 권유(`해 보세요`)·질문(`해봤나요?`)은 넘긴다.
const FIRST_PERSON_RE = /(?:해|써|만들어|돌려)\s?봤(?:는데|더니|고|어요|습니다|다)(?!\s*\?)/g;
const MIN_ALT_LENGTH = 10;

// 한글·CJK 문장부호(「」→ 등)가 오면 링크가 끝난 것으로 본다(`…/abc에서`). 끝의 문장부호도 뗀다.
const URL_RE = /(?<![\w.])(?:https?:\/\/|www\.)[^\s<>"'`()[\]{}ㄱ-ㆎ가-힣—…←-⇿　-〿＀-￯]+/gi;
// 맨 `M/D`는 분수·쪽 번호와 섞이므로 요일·조사·쉼표·시각·행사 동사가 뒤따를 때만 날짜로 본다.
const DATE_RE =
  /(\d{4})[-.](\d{1,2})[-.](\d{1,2})|(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일|(?<![\d./-])(\d{1,2})\/(\d{1,2})(?![\d/])(?=\s*(?:\(|,|[월화수목금토일]요일|오[전후]|\d{1,2}(?:시|:\d{2})|[은는이가의에]|까지|부터|개최|마감|시작|오픈|진행))/g;

type FoundDate = { text: string; y?: number; m: number; d: number };

function findDates(text: string): FoundDate[] {
  // 링크 경로의 숫자(`/2026/11/22/`)를 날짜로 읽지 않도록 링크를 먼저 지운다.
  return [...text.replace(URL_RE, ' ').matchAll(DATE_RE)].flatMap((m) => {
    const y = m[1] ?? m[4];
    const mo = Number(m[2] ?? m[5] ?? m[7]);
    const d = Number(m[3] ?? m[6] ?? m[8]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return [];
    return [{ text: m[0].trim(), y: y ? Number(y) : undefined, m: mo, d }];
  });
}

const sameDate = (a: FoundDate, b: FoundDate) =>
  a.m === b.m && a.d === b.d && (a.y === undefined || b.y === undefined || a.y === b.y);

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
// 스킴·`www.`를 떼고 호스트를 소문자로 맞춘 뒤 비교한다.
const normalizeUrl = (url: string) => {
  const [host, ...path] = url
    .replace(/^(?:https?:\/\/)?(?:www\.)?/i, '')
    .replace(/\/+$/, '')
    .split('/');
  return [host.toLowerCase(), ...path].join('/');
};

/**
 * `info.date`가 있거나 메모 글(`memo`)이면 확정 정보·재료(`material`)·메모에 없는 날짜를,
 * 그리고 신청 링크·출처·메모에 없는 링크를 찾는다.
 */
export function findFactMismatches(
  text: string,
  info: EventInfo,
  allowedUrls: string[],
  material = '',
  memo?: string,
): string[] {
  const issues: string[] = [];

  if (info.date || memo !== undefined) {
    const allowedDates = findDates([...Object.values(info), material, memo ?? ''].join('\n'));
    for (const found of findDates(text)) {
      if (!allowedDates.some((a) => sameDate(a, found))) {
        issues.push(
          memo !== undefined
            ? `날짜 「${found.text}」가 메모에 없습니다`
            : `날짜 「${found.text}」가 확정 날짜 ${info.date}나 재료에 없습니다`,
        );
      }
    }
  }

  const allowed = new Set(
    [info.signupUrl, ...allowedUrls, ...extractUrls(memo ?? '')]
      .filter((u): u is string => !!u)
      .map(normalizeUrl),
  );
  for (const url of new Set(extractUrls(text))) {
    if (!allowed.has(normalizeUrl(url))) {
      issues.push(`링크 ${url}가 신청 링크나 출처에 없습니다`);
    }
  }
  return issues;
}

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// 국내 전화번호(010-1234-5678, 051 123 4567, 02.123.4567, +82 10-…). 숫자만 남겨 비교한다.
const PHONE_RE = /(?<!\d)(?:\+82[-.\s]?|0)\d{1,2}[-.\s]?\d{3,4}[-.\s]?\d{4}(?!\d)/g;
const phoneDigits = (p: string) => p.replace(/\D/g, '').replace(/^82/, '0');

/** 재료(`source`)에 없는 전화번호·이메일을 찾는다. 사람 소개 글이 연락처를 지어내지 않게 한다. */
export function findUnknownContacts(text: string, source: string, sourceName: string): string[] {
  const bare = text.replace(URL_RE, ' ');
  const knownEmails = new Set([...source.matchAll(EMAIL_RE)].map((m) => m[0].toLowerCase()));
  const knownPhones = new Set([...source.matchAll(PHONE_RE)].map((m) => phoneDigits(m[0])));
  return [
    ...[...new Set([...bare.matchAll(PHONE_RE)].map((m) => m[0]))]
      .filter((p) => !knownPhones.has(phoneDigits(p)))
      .map((p) => `전화번호 「${p}」가 ${sourceName}에 없습니다`),
    ...[...new Set([...bare.matchAll(EMAIL_RE)].map((m) => m[0]))]
      .filter((e) => !knownEmails.has(e.toLowerCase()))
      .map((e) => `이메일 「${e}」가 ${sourceName}에 없습니다`),
  ];
}

export function findUnbackedFirstPerson(text: string, operatorMemo: string): string[] {
  if (operatorMemo.trim()) return [];
  const found = [...new Set(text.match(FIRST_PERSON_RE))];
  return found.length
    ? [`운영진 메모 없이 1인칭 경험을 썼습니다: ${found.map((m) => `「${m}」`).join(', ')}`]
    : [];
}

/** 비어 있는 카드 제목·본문을 찾는다. 대체 텍스트는 `findMissingAlt`가 본다. 사진 카드는 제목이 없고 설명은 비어도 된다. */
export function findEmptyFields(c: PostContent): string[] {
  return c.instagram.slides.flatMap((s, i) =>
    s.photo
      ? []
      : [
          ...(s.title.trim() ? [] : [`카드 ${i + 1}의 제목이 비어 있습니다`]),
          ...(s.body.trim() ? [] : [`카드 ${i + 1}의 본문이 비어 있습니다`]),
        ],
  );
}

export function findMissingAlt(c: PostContent): string[] {
  return c.instagram.slides.flatMap((s, i) => {
    const alt = s.alt.trim();
    if (!s.photo && alt === s.title.trim())
      return [`카드 ${i + 1}의 대체 텍스트가 제목과 같습니다`];
    if (alt.length < MIN_ALT_LENGTH)
      return [`카드 ${i + 1}의 대체 텍스트가 ${MIN_ALT_LENGTH}자보다 짧습니다`];
    return [];
  });
}

/** 카드에 다 들어가지 않을 수 있는 글을 찾는다. 넘으면 승인 전에 고쳐야 한다. */
export function findLengthIssues(c: PostContent): string[] {
  return [
    ...(c.instagram.caption.length > CAPTION_MAX ? [`캡션이 ${CAPTION_MAX}자를 넘습니다`] : []),
    ...(c.threads.text.length > THREADS_MAX ? [`스레드 본문이 ${THREADS_MAX}자를 넘습니다`] : []),
    ...slideLengthIssues(c),
  ];
}

const slideLengthIssues = (c: PostContent) =>
  c.instagram.slides.flatMap((s, i) =>
    s.photo
      ? []
      : [
          ...(s.title.length > SLIDE_TITLE_MAX
            ? [`카드 ${i + 1}의 제목이 ${SLIDE_TITLE_MAX}자를 넘습니다`]
            : []),
          ...(s.body.length > SLIDE_BODY_MAX
            ? [`카드 ${i + 1}의 본문이 ${SLIDE_BODY_MAX}자를 넘습니다`]
            : []),
          ...(bodyParagraphCount(s.body) > SLIDE_BODY_MAX_PARAGRAPHS
            ? [`카드 ${i + 1}의 본문이 ${SLIDE_BODY_MAX_PARAGRAPHS}문단을 넘습니다`]
            : []),
        ],
  );

/**
 * 쓸 수 없는 틀(`allowed` 밖)을 고른 글자 카드를 본문 틀로 바꾸고, 바꾼 카드 번호(0부터)를 돌려준다.
 * 이미 고친 자동 수정이므로 검사 문제(issues)로 남기지 않는다. 남기면 승인이 막힌다(명세 §5.4).
 * 사진 카드는 코드가 틀을 정하므로 보지 않는다.
 */
export function fixDisallowedLayouts(
  c: PostContent,
  allowed: readonly CardLayout[],
): { content: PostContent; fixed: number[] } {
  const fixed: number[] = [];
  const slides = c.instagram.slides.map((s, i) => {
    if (s.photo || !s.layout || allowed.includes(s.layout)) return s;
    fixed.push(i);
    return { ...s, layout: 'body' as const };
  });
  return { content: { ...c, instagram: { ...c.instagram, slides } }, fixed };
}

export function runChecks(
  c: PostContent,
  ctx: {
    info: EventInfo;
    sources: string[];
    operatorMemo: string;
    material: string;
    /** 메모 글이면 그 메모. 공개 정보 자리에서 날짜·링크·연락처의 근거가 된다. */
    memo?: string;
    /** 출처 말고 글에 써도 되는 링크(후기 앨범 링크). 재료 속 다른 링크는 근거로 받지 않는다. */
    allowedUrls?: string[];
    bannedPhrases: string[];
    /** 캡션 이모지 한도(생성 때 인스타그램 문체 샘플로 정한 값). 없으면 3. */
    maxEmoji?: number;
  },
): string[] {
  const text = allText(c);
  const voice = findVoiceIssues(c, { maxEmoji: ctx.maxEmoji ?? DEFAULT_MAX_EMOJI });
  // 문체 패턴과 겹친 금지 표현은 문체 검사 문구로 한 번만 보인다(명세 §5.3).
  const overlaps = (p: string) => {
    const lp = p.toLowerCase();
    return voice.matched.some((m) => m.toLowerCase().includes(lp) || lp.includes(m.toLowerCase()));
  };
  const urls = extractUrls(text).map(normalizeUrl);
  const missingSource =
    ctx.sources.length > 0 && !ctx.sources.some((s) => urls.includes(normalizeUrl(s)));
  return [
    ...findBannedPhrases(text, ctx.bannedPhrases)
      .filter((p) => !overlaps(p))
      .map((p) => `금지 표현 「${p}」${objectParticle(p)} 썼습니다`),
    ...voice.issues,
    ...findFactMismatches(
      text,
      ctx.info,
      [...ctx.sources, ...(ctx.allowedUrls ?? [])],
      ctx.material,
      ctx.memo,
    ),
    ...findUnknownContacts(
      text,
      [...Object.values(ctx.info), ctx.material, ctx.memo ?? '', ...ctx.sources].join('\n'),
      ctx.memo !== undefined ? '메모' : '재료',
    ),
    ...findUnbackedFirstPerson(text, ctx.operatorMemo),
    ...findEmptyFields(c),
    ...findMissingAlt(c),
    ...findLengthIssues(c),
    ...(missingSource ? ['원문 링크가 없습니다'] : []),
  ];
}
