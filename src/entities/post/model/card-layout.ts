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
