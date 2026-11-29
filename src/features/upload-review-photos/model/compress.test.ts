import { expect, test, vi } from 'vitest';
import { centerCrop, encodeUnderLimit, PhotoTooLargeError } from './compress';

test('가로 사진은 가운데를 4:5로 자른다', () => {
  expect(centerCrop(4000, 3000)).toEqual({ sx: 800, sy: 0, sw: 2400, sh: 3000 });
});

test('세로로 긴 사진은 위아래를 자른다', () => {
  expect(centerCrop(1000, 2000)).toEqual({ sx: 0, sy: 375, sw: 1000, sh: 1250 });
});

const blobOf = (size: number) => ({ size }) as Blob;

test('품질을 0.1씩 낮춰 한도 아래가 되면 멈춘다', async () => {
  const encode = vi.fn(async (q: number) => blobOf(q > 0.8 ? 900_000 : 700_000));
  expect((await encodeUnderLimit(encode)).size).toBe(700_000);
  expect(encode.mock.calls.map(([q]) => q)).toEqual([0.85, 0.75]);
});

test('0.45에서도 넘으면 PhotoTooLargeError', async () => {
  const encode = vi.fn(async (_q: number) => blobOf(900_000));
  await expect(encodeUnderLimit(encode)).rejects.toBeInstanceOf(PhotoTooLargeError);
  expect(encode.mock.calls.map(([q]) => q)).toEqual([0.85, 0.75, 0.65, 0.55, 0.45]);
});
