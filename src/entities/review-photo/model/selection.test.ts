import { expect, test } from 'vitest';
import { makeReviewPhoto, moveSelection, type ReviewPhoto, toggleSelection } from '..';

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
