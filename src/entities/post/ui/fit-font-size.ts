/**
 * 글자 수로 글자 크기를 고른다(BrandKit §11). `steps`는 짧은 한도부터 `[최대 글자 수, px]`로 둔다.
 * 마지막 단계보다 길면 마지막 크기다. Satori에는 글 너비를 재는 방법이 없어 글자 수로 어림한다.
 */
export function fitFontSize(text: string, steps: readonly (readonly [number, number])[]): number {
  return (steps.find(([max]) => text.length <= max) ?? steps[steps.length - 1])[1];
}
