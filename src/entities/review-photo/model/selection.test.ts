import { expect, test } from 'vitest';
import {
  groupPhotoCards,
  makeReviewPhoto,
  moveSelection,
  type ReviewPhoto,
  toggleSelection,
} from '..';

const apply = (photos: ReviewPhoto[], changes: { id: string; selectedOrder: number | null }[]) =>
  photos.map((p) => {
    const c = changes.find((x) => x.id === p.id);
    return c ? { ...p, selectedOrder: c.selectedOrder } : p;
  });
const orders = (photos: ReviewPhoto[]) => photos.map((p) => p.selectedOrder);
const photos = (n: number) => Array.from({ length: n }, (_, i) => makeReviewPhoto({ id: `p${i}` }));

test('누른 순서대로 1번부터 번호가 붙는다', () => {
  let ps = photos(4);
  for (const id of ['p2', 'p0', 'p3']) ps = apply(ps, toggleSelection(ps, id));
  expect(orders(ps)).toEqual([2, null, 1, 3]);
});

test('고른 사진을 풀면 뒤 번호가 하나씩 당겨진다', () => {
  let ps = photos(3);
  for (const id of ['p0', 'p1', 'p2']) ps = apply(ps, toggleSelection(ps, id));
  ps = apply(ps, toggleSelection(ps, 'p1'));
  expect(orders(ps)).toEqual([1, null, 2]);
});

test('8장을 고르면 9번째는 고르지 않는다', () => {
  let ps = photos(9);
  for (let i = 0; i < 8; i++) ps = apply(ps, toggleSelection(ps, `p${i}`));
  expect(toggleSelection(ps, 'p8')).toEqual([]);
});

test('순서를 앞뒤로 바꾸면 두 사진의 번호를 맞바꾼다', () => {
  let ps = photos(3);
  for (const id of ['p0', 'p1', 'p2']) ps = apply(ps, toggleSelection(ps, id));
  ps = apply(ps, moveSelection(ps, 'p1', -1));
  expect(orders(ps)).toEqual([2, 1, 3]);
  ps = apply(ps, moveSelection(ps, 'p0', 1));
  expect(orders(ps)).toEqual([3, 1, 2]);
  expect(moveSelection(ps, 'p0', 1)).toEqual([]);
  expect(moveSelection(ps, 'p1', -1)).toEqual([]);
});

const sizesOf = (cards: unknown[][]) => cards.map((c) => c.length);
const nums = (n: number) => Array.from({ length: n }, (_, i) => i);

test('묶음이 없으면 사진마다 카드 한 장이다', () => {
  expect(groupPhotoCards(nums(3), [])).toEqual([[0], [1], [2]]);
  expect(groupPhotoCards([], [2])).toEqual([]);
});

test('묶음대로 앞에서 채우고, 모자란 카드는 있는 만큼, 남은 사진은 한 장씩이다', () => {
  expect(sizesOf(groupPhotoCards(nums(5), [2, 4]))).toEqual([2, 3]);
  expect(groupPhotoCards(nums(7), [2, 4])).toEqual([[0, 1], [2, 3, 4, 5], [6]]);
  expect(sizesOf(groupPhotoCards(nums(2), [2, 4, 1]))).toEqual([2]);
});

test('1·2·4가 아닌 묶음 값은 1장으로 본다', () => {
  expect(sizesOf(groupPhotoCards(nums(6), [3, 0, -2, 2.5, 4]))).toEqual([1, 1, 1, 1, 2]);
});

test('묶음을 적용한 사진 카드가 8장을 넘으면 더 고르지 않는다', () => {
  let ps = photos(15);
  for (let i = 0; i < 14; i++) ps = apply(ps, toggleSelection(ps, `p${i}`, [4, 4]));
  expect(ps.filter((p) => p.selectedOrder !== null)).toHaveLength(14);
  expect(toggleSelection(ps, 'p14', [4, 4])).toEqual([]);
});

test('묶음을 늘려도 사진은 20장까지 고른다', () => {
  let ps = photos(21);
  const sizes = [4, 4, 4, 4, 4];
  for (let i = 0; i < 20; i++) ps = apply(ps, toggleSelection(ps, `p${i}`, sizes));
  expect(ps.filter((p) => p.selectedOrder !== null)).toHaveLength(20);
  expect(toggleSelection(ps, 'p20', sizes)).toEqual([]);
});
