import { z } from 'zod';
import {
  generatedContentSchema,
  generatedTextSlideSchema,
  hasPhotoSlides,
  type PostContent,
  postContentSchema,
  type RevisionScope,
  type Slide,
  slideSchema,
} from '@/entities/post';

/** 사진 없는 글의 수정 결과. 생성 결과와 같되 카드 틀(`layout`)은 받지 않는다. */
const revisedTextContentSchema = generatedContentSchema.extend({
  instagram: generatedContentSchema.shape.instagram.extend({
    slides: z.array(generatedTextSlideSchema).min(3).max(5),
  }),
});

/**
 * Claude 응답을 검증할 스키마. 사진 글은 원래 장수 그대로 받고, 사진 카드는 제목·본문이 비어도 된다.
 * 사진 참조(`photo`)와 카드 틀(`layout`)은 받지 않는다. 합칠 때 원래 글에서 되살린다.
 */
export function revisionSchemaFor(current: PostContent): z.ZodType<PostContent> {
  if (!hasPhotoSlides(current)) return revisedTextContentSchema;
  const photoAt = current.instagram.slides.map((s) => !!s.photo);
  return postContentSchema
    .extend({
      instagram: postContentSchema.shape.instagram.extend({
        slides: z
          .array(slideSchema.omit({ photo: true, layout: true }).extend({ alt: z.string().min(1) }))
          .length(current.instagram.slides.length),
      }),
    })
    .superRefine((c, ctx) => {
      // 글자 카드 자리는 생성 스키마처럼 제목·본문이 있어야 한다. 사진 카드 자리만 비어도 된다.
      c.instagram.slides.forEach((s, i) => {
        if (photoAt[i]) return;
        for (const key of ['title', 'body'] as const)
          if (!s[key])
            ctx.addIssue({
              code: 'custom',
              path: ['instagram', 'slides', i, key],
              message: '글자 카드의 제목·본문은 비울 수 없습니다',
            });
      });
    });
}

/** 카드 틀은 운영진이 글 상세에서 바꾼다. AI 수정 결과에 틀이 있어도 원래 카드(`current`)의 틀을 쓴다. */
const keepLayout = ({ layout: _, ...revised }: Slide, current: Slide | undefined): Slide =>
  current?.layout ? { ...revised, layout: current.layout } : revised;

/** 사진 카드는 설명(`body`)과 대체 텍스트만 고친다. 사진·위치·틀은 원래 글을 따른다. */
const reviseSlide = (current: Slide, revised: Slide | undefined): Slide =>
  !revised
    ? current
    : current.photo
      ? { ...current, body: revised.body, alt: revised.alt }
      : keepLayout(revised, current);

/** 범위 밖은 `current` 값을 그대로 쓴다. Claude가 범위 밖을 건드려도 저장되지 않는다. */
export function mergeRevision(
  current: PostContent,
  revised: PostContent,
  scope: RevisionScope,
): PostContent {
  switch (scope.kind) {
    case 'all':
      if (!hasPhotoSlides(current))
        return {
          ...revised,
          instagram: {
            ...revised.instagram,
            slides: revised.instagram.slides.map((s, i) =>
              keepLayout(s, current.instagram.slides[i]),
            ),
          },
        };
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
