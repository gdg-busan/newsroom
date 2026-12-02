import {
  MAX_PHOTO_CARDS,
  MAX_SELECTED_PHOTOS,
  PHOTO_CARD_SIZES,
  type ReviewPhoto,
  type SelectionChange,
} from './schema';

const isCardSize = (n: number) => (PHOTO_CARD_SIZES as readonly number[]).includes(n);

/**
 * 고른 순서대로 `sizes`만큼 앞 카드부터 채우고 남은 사진은 한 장씩 카드로 만든다.
 * 사진이 모자란 카드는 있는 만큼만, 빈 카드는 만들지 않는다. 1·2·4가 아닌 값은 1장으로 본다.
 */
export function groupPhotoCards<T>(photos: T[], sizes: number[]): T[][] {
  const cards: T[][] = [];
  for (let i = 0, c = 0; i < photos.length; c++) {
    const size = c < sizes.length && isCardSize(sizes[c]) ? sizes[c] : 1;
    cards.push(photos.slice(i, i + size));
    i += size;
  }
  return cards;
}

/**
 * 고르거나 푼다. 고르면 마지막 번호 다음, 풀면 뒤 번호를 하나씩 당긴다.
 * 고르면 사진이 20장을 넘거나 묶음(`sizes`)을 적용한 사진 카드가 8장을 넘을 때 아무것도 바꾸지 않는다(빈 배열).
 */
export function toggleSelection(
  photos: ReviewPhoto[],
  id: string,
  sizes: number[] = [],
): SelectionChange[] {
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
  if (groupPhotoCards([...selected, 0], sizes).length > MAX_PHOTO_CARDS) return [];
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
