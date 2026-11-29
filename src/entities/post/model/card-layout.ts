import type { EventStage, PostKind, Slide } from './schema';

/** 본문에 쓸 수 있는 줄 수(문단 사이 간격 포함). 카드 높이에서 슬러그·제목·로고 자리를 뺀 값이다. */
export const BODY_MAX_LINES = 9;
/** 한 줄에 들어가는 글자 수. 실제(약 21~27자)보다 작게 잡아 넘침을 막는다. */
const CHARS_PER_LINE = 20;

/**
 * 문단마다 줄 수 한도를 정한다. 예산을 넘는 문단은 남은 줄로 줄이고(말줄임) 이후 문단은 버린다.
 * Satori에는 글 높이를 재는 방법이 없어 글자 수로 줄 수를 어림한다.
 */
export function planBodyLayout(paragraphs: string[]): { text: string; maxLines: number }[] {
  const plan: { text: string; maxLines: number }[] = [];
  let left = BODY_MAX_LINES;
  for (const text of paragraphs.filter(Boolean)) {
    if (left <= 0) break;
    plan.push({ text, maxLines: left });
    left -= Math.max(1, Math.ceil(text.length / CHARS_PER_LINE));
  }
  return plan;
}

/** 카드 틀. 이름마다 카드 모양이 하나다(명세 §5.3). */
export const CARD_LAYOUTS = [
  'cover',
  'body',
  'info',
  'dday',
  'cta',
  'photoCover',
  'photo',
  'photoClosing',
] as const;
export type CardLayout = (typeof CARD_LAYOUTS)[number];

/** 카드의 틀. `layout`이 있으면 그 값, 없는 예전 글은 위치로 읽는다. */
export function slideLayout(
  slide: Slide,
  index: number,
  total: number,
  isPhotoPost: boolean,
): CardLayout {
  if (slide.layout) return slide.layout;
  if (index === 0) return isPhotoPost ? 'photoCover' : 'cover';
  if (slide.photo) return 'photo';
  if (index === total - 1) return isPhotoPost ? 'photoClosing' : 'cta';
  return 'body';
}

/**
 * 생성에서 Claude가 고를 수 있는 틀(명세 §5.4). 사진 글의 틀은 코드가 정한다(`assemblePhotoContent`).
 * 카운트다운은 D-Day 카드로 열고, 회고와 행사 없는 글에는 행사 소개 카드가 없다.
 */
export function allowedLayouts(kind: PostKind, stage?: EventStage | null): CardLayout[] {
  if (kind !== 'event' || stage === 'review') return ['cover', 'body', 'cta'];
  if (stage === 'countdown') return ['dday', 'body', 'cta'];
  return ['cover', 'body', 'info', 'cta'];
}
