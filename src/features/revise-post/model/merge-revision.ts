import { z } from 'zod';
import {
  generatedContentSchema,
  hasPhotoSlides,
  type PostContent,
  postContentSchema,
  type RevisionScope,
  type Slide,
  slideSchema,
} from '@/entities/post';

/**
 * Claude 응답을 검증할 스키마. 사진 글은 원래 장수 그대로 받고, 사진 카드는 제목·본문이 비어도 된다.
 * 사진 참조(`photo`)는 받지 않는다. 합칠 때 원래 글에서 되살린다.
 */
export function revisionSchemaFor(current: PostContent): z.ZodType<PostContent> {
  if (!hasPhotoSlides(current)) return generatedContentSchema;
  return postContentSchema.extend({
    instagram: postContentSchema.shape.instagram.extend({
      slides: z
        .array(slideSchema.omit({ photo: true }).extend({ alt: z.string().min(1) }))
        .length(current.instagram.slides.length),
    }),
  });
}

/** 사진 카드는 대체 텍스트만 고친다. 사진과 위치는 원래 글을 따른다. */
const reviseSlide = (current: Slide, revised: Slide | undefined): Slide =>
  !revised ? current : current.photo ? { ...current, alt: revised.alt } : revised;

/** 범위 밖은 `current` 값을 그대로 쓴다. Claude가 범위 밖을 건드려도 저장되지 않는다. */
export function mergeRevision(
  current: PostContent,
  revised: PostContent,
  scope: RevisionScope,
): PostContent {
  switch (scope.kind) {
    case 'all':
      if (!hasPhotoSlides(current)) return revised;
      return {
        ...revised,
        instagram: {
          ...revised.instagram,
          slides: current.instagram.slides.map((s, i) =>
            reviseSlide(s, revised.instagram.slides[i]),
          ),
        },
      };
    case 'slide':
      return {
        ...current,
        instagram: {
          ...current.instagram,
          slides: current.instagram.slides.map((s, i) =>
            i === scope.index ? reviseSlide(s, revised.instagram.slides[i]) : s,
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
