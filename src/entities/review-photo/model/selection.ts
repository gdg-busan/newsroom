import { MAX_SELECTED_PHOTOS, type ReviewPhoto, type SelectionChange } from './schema';

/**
 * 고르거나 푼다. 고르면 마지막 번호 다음, 풀면 뒤 번호를 하나씩 당긴다.
 * 이미 8장을 골랐으면 아무것도 바꾸지 않는다(빈 배열).
 */
export function toggleSelection(photos: ReviewPhoto[], id: string): SelectionChange[] {
  const target = photos.find((p) => p.id === id);
  if (!target) return [];
  const order = target.selectedOrder;
  if (order !== null) {
    return [
      { id, selectedOrder: null },
      ...photos
        .filter((p) => p.selectedOrder !== null && p.selectedOrder > order)
        .map((p) => ({ id: p.id, selectedOrder: (p.selectedOrder as number) - 1 })),
    ];
  }
  const selected = photos.flatMap((p) => (p.selectedOrder === null ? [] : [p.selectedOrder]));
  if (selected.length >= MAX_SELECTED_PHOTOS) return [];
  return [{ id, selectedOrder: Math.max(0, ...selected) + 1 }];
}

/** 고른 사진을 한 칸 앞(-1)이나 뒤(1)로 옮긴다. 옮길 자리가 없으면 빈 배열. */
export function moveSelection(photos: ReviewPhoto[], id: string, dir: -1 | 1): SelectionChange[] {
  const order = photos.find((p) => p.id === id)?.selectedOrder ?? null;
  if (order === null) return [];
  const other = photos.find((p) => p.selectedOrder === order + dir);
  if (!other) return [];
  return [
    { id, selectedOrder: order + dir },
    { id: other.id, selectedOrder: order },
  ];
}

/** 고른 사진을 고른 순서대로. */
export const selectedPhotos = (photos: ReviewPhoto[]) =>
  photos
    .filter((p) => p.selectedOrder !== null)
    .sort((a, b) => (a.selectedOrder as number) - (b.selectedOrder as number));
