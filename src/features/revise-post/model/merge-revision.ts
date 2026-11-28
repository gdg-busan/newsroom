import type { PostContent, RevisionScope } from '@/entities/post';

/** 범위 밖은 `current` 값을 그대로 쓴다. Claude가 범위 밖을 건드려도 저장되지 않는다. */
export function mergeRevision(
  current: PostContent,
  revised: PostContent,
  scope: RevisionScope,
): PostContent {
  switch (scope.kind) {
    case 'all':
      return revised;
    case 'slide':
      return {
        ...current,
        instagram: {
          ...current.instagram,
          slides: current.instagram.slides.map((s, i) =>
            i === scope.index ? (revised.instagram.slides[i] ?? s) : s,
          ),
        },
      };
    case 'caption':
      return {
        ...current,
        instagram: { ...current.instagram, caption: revised.instagram.caption },
      };
    case 'threads':
      return { ...current, threads: revised.threads };
  }
}
