import { VOICE_PATTERNS } from '@/shared/lib/prompting';
import { objectParticle } from '@/shared/lib/utils';
import type { PostContent } from './schema';

/** 문체 샘플이 없을 때 캡션 이모지 한도. */
export const DEFAULT_MAX_EMOJI = 3;
const MAX_HASHTAGS = 3;
/** 종결어미 혼용으로 보려면 문체마다 이만큼의 문장이 있어야 한다(명세 §7-1). */
const MIN_MIXED_SENTENCES = 2;

const CATEGORY_LABEL = { translationese: '번역투', cliche: '상투 표현' } as const;

// 행사·발표 제목 속 표현이 걸리지 않게 인용 안을 지운다. 낱따옴표는 영어 축약(`it's`)과 섞이므로 한 줄 안에서만 본다.
const QUOTED_RE = /「[^」]*」|『[^』]*』|“[^”]*”|‘[^’]*’|"[^"\n]*"|'[^'\n]*'/g;
const stripQuotes = (text: string) => text.replace(QUOTED_RE, ' ');

const EMOJI_RE = /\p{Emoji_Presentation}|\p{Extended_Pictographic}️/u;
const segmenter = new Intl.Segmenter('ko', { granularity: 'grapheme' });

/** 글자(grapheme) 단위로 이모지를 센다. `👩‍💻`, `👍🏽`도 하나다. 글자형 기호(`©`)는 세지 않는다. */
export function countEmoji(text: string): number {
  return [...segmenter.segment(text)].filter((s) => EMOJI_RE.test(s.segment)).length;
}

/** 문체 샘플 중 가장 많은 이모지 수. 샘플이 없으면 기본값 3. */
export function maxEmojiFromSamples(samples: { text: string }[]): number {
  return samples.length ? Math.max(...samples.map((s) => countEmoji(s.text))) : DEFAULT_MAX_EMOJI;
}

/** 캡션 이모지 한도. 인스타그램 문체 샘플로 정한다. 생성 때 정해 `checkContext`에 저장한다. */
export const captionMaxEmoji = (samples: { channel: string; text: string }[]) =>
  maxEmojiFromSamples(samples.filter((s) => s.channel === 'instagram'));

const FORMAL_END = /(?:니다|니까|십시오)$/;
// 해요체 어미 앞 글자로 좁힌다. 「필요」「개요」「주요」처럼 명사로 끝나는 안내 줄은 세지 않는다.
const POLITE_END = /(?:[아어여애에워와봐줘돼해세예래네데게가내까서져쳐켜려둬셔]|군|걸)요$|죠$/;

/** 문장 끝(`[.!?…]` 또는 줄 끝)의 종결어미만 보고 합니다체·해요체가 각각 2문장 이상이면 섞였다고 본다. */
function mixesEndings(text: string): boolean {
  const ends = text
    .split(/[.!?…\n]+/)
    .map((s) => s.replace(/[^가-힣A-Za-z0-9]+$/u, ''))
    .filter(Boolean);
  const count = (re: RegExp) => ends.filter((s) => re.test(s)).length;
  return count(FORMAL_END) >= MIN_MIXED_SENTENCES && count(POLITE_END) >= MIN_MIXED_SENTENCES;
}

/**
 * 기본 문체 기준의 확정 패턴·종결어미 혼용·캡션 해시태그·캡션 이모지를 찾는다. 인용 안은 보지 않는다.
 * `matched`는 패턴에 걸린 원문 조각이다(금지 표현과 겹친 결과를 한 번만 보이는 데 쓴다).
 */
export function findVoiceIssues(
  c: PostContent,
  { maxEmoji }: { maxEmoji: number },
): { issues: string[]; matched: string[] } {
  const caption = stripQuotes(c.instagram.caption);
  const threads = stripQuotes(c.threads.text);
  const text = [
    ...c.instagram.slides.flatMap((s) => [stripQuotes(s.title), stripQuotes(s.body)]),
    caption,
    threads,
  ].join('\n');

  const issues: string[] = [];
  const matched: string[] = [];
  for (const p of VOICE_PATTERNS) {
    const found = [...text.matchAll(new RegExp(p.re.source, `${p.re.flags}g`))].map((m) => m[0]);
    if (!found.length) continue;
    matched.push(...found);
    issues.push(`${CATEGORY_LABEL[p.category]} 「${p.label}」${objectParticle(p.label)} 썼습니다`);
  }
  if (mixesEndings(caption)) issues.push('캡션에 합니다체와 해요체가 섞였습니다');
  if (mixesEndings(threads)) issues.push('스레드 본문에 합니다체와 해요체가 섞였습니다');

  // 개수는 원문으로 센다. 인용 지우기는 표현·종결어미 검사용이다.
  // 숫자만 있는 회차 표기(`#2`)와 키캡 이모지(`#️⃣`)는 해시태그가 아니다.
  const hashtags =
    c.instagram.caption.match(/(?<!\S)#(?![\uFE0F\u20E3])(?!\d+(?![^\s#]))[^\s#]+/g)?.length ?? 0;
  if (hashtags > MAX_HASHTAGS) issues.push(`해시태그가 ${hashtags}개입니다(${MAX_HASHTAGS}개까지)`);

  // ponytail: 캡션만 센다. 스레드도 세려면 채널별 한도를 `checkContext`에 따로 둔다.
  const emoji = countEmoji(c.instagram.caption);
  if (emoji > maxEmoji) {
    // 샘플 최대가 기본값과 같은 3이면 구분하지 않고 기본 문구로 보인다.
    const limit =
      maxEmoji === DEFAULT_MAX_EMOJI ? `${maxEmoji}개까지` : `문체 샘플 최대 ${maxEmoji}개`;
    issues.push(`이모지가 ${emoji}개입니다(${limit})`);
  }
  return { issues, matched };
}
