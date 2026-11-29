import {
  PHOTO_SIZE,
  PHOTO_TARGET_BYTES,
  THUMB_MAX_BYTES,
  THUMB_SIZE,
} from '@/entities/review-photo';

export class PhotoTooLargeError extends Error {
  constructor() {
    super('사진을 줄이지 못했습니다');
    this.name = 'PhotoTooLargeError';
  }
}

/** 가운데 기준으로 `ratio`(가로/세로) 영역을 자른다. */
export function centerCrop(w: number, h: number, ratio = 4 / 5) {
  if (w / h > ratio) {
    const sw = Math.round(h * ratio);
    return { sx: Math.round((w - sw) / 2), sy: 0, sw, sh: h };
  }
  const sh = Math.round(w / ratio);
  return { sx: 0, sy: Math.round((h - sh) / 2), sw: w, sh };
}

const QUALITIES = [0.85, 0.75, 0.65, 0.55, 0.45];

/** JPEG 품질을 0.85부터 0.1씩 낮춰 `limit` 이하가 되는 첫 결과를 쓴다. 0.45에서도 넘으면 던진다. */
export async function encodeUnderLimit(
  encode: (q: number) => Promise<Blob>,
  limit = PHOTO_TARGET_BYTES,
): Promise<Blob> {
  for (const q of QUALITIES) {
    const blob = await encode(q);
    if (blob.size <= limit) return blob;
  }
  throw new PhotoTooLargeError();
}

function draw(bitmap: ImageBitmap, size: { width: number; height: number }) {
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas를 쓸 수 없습니다');
  ctx.imageSmoothingQuality = 'high';
  const { sx, sy, sw, sh } = centerCrop(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, sx, sy, sw, sh, 0, 0, size.width, size.height);
  return (q: number) =>
    new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('JPEG로 바꾸지 못했습니다'))),
        'image/jpeg',
        q,
      ),
    );
}

/** 가운데 4:5로 잘라 1080×1350 원본(800KB 이하)과 270×338 미리보기 JPEG를 만든다. */
export async function compressPhoto(file: File): Promise<{ full: Blob; thumb: Blob }> {
  // 사진의 회전 정보(EXIF)를 적용해 읽는다.
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const full = await encodeUnderLimit(draw(bitmap, PHOTO_SIZE));
    const thumb = await encodeUnderLimit(draw(bitmap, THUMB_SIZE), THUMB_MAX_BYTES);
    return { full, thumb };
  } finally {
    bitmap.close();
  }
}
