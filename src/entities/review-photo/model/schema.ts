import { z } from 'zod';

/** 한 행사에 올릴 수 있는 사진 수(설계자 판단). */
export const MAX_PHOTOS_PER_EVENT = 30;
/** 후기 글에 고를 수 있는 사진 수(설계자 판단: Claude에 넘기는 이미지 수를 제한). */
export const MAX_SELECTED_PHOTOS = 20;
/** 사진 카드 수. 표지·마무리 카드를 더해 캐러셀 10장이다. */
export const MAX_PHOTO_CARDS = 8;
/** 사진 카드 한 장에 넣을 수 있는 사진 수. */
export const PHOTO_CARD_SIZES = [1, 2, 4] as const;
/** 브라우저가 맞추는 원본 크기. 보안 규칙은 `data`를 1,000,000바이트까지 받는다. */
export const PHOTO_TARGET_BYTES = 800_000;
/** 보안 규칙의 미리보기 `thumb` 상한. */
export const THUMB_MAX_BYTES = 100_000;
export const PHOTO_SIZE = { width: 1080, height: 1350 } as const;
export const THUMB_SIZE = { width: 270, height: 338 } as const;

/**
 * `events/{eventId}/photos/{photoId}`의 미리보기 문서. 원본 JPEG는 `blob/full` 문서의 `data`에 있다.
 * `thumb`은 저장소에서 읽을 때 `Uint8Array`로 바꾼다(클라이언트 `Bytes`, Admin `Buffer`).
 */
export const reviewPhotoSchema = z.object({
  id: z.string(),
  // `instanceof`는 실행 환경(realm)이 다르면 틀리므로 `ArrayBuffer.isView`로 본다.
  thumb: z.custom<Uint8Array>((v) => ArrayBuffer.isView(v) && !(v instanceof DataView)),
  width: z.number(),
  height: z.number(),
  size: z.number(),
  uploadedAt: z.string(),
  uploadedBy: z.string(),
  /** 고른 순서(1부터). 고르지 않았으면 `null`. */
  selectedOrder: z.number().nullable().default(null),
  /** 이 사진을 쓰는 글. 글을 만들기 시작할 때 기록한다. */
  usedByPostId: z.string().nullable().default(null),
});
export type ReviewPhoto = z.infer<typeof reviewPhotoSchema>;

export type SelectionChange = { id: string; selectedOrder: number | null };
