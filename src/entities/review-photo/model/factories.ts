import type { ReviewPhoto } from './schema';

export function makeReviewPhoto(overrides: Partial<ReviewPhoto> = {}): ReviewPhoto {
  return {
    id: 'ph1',
    thumb: new Uint8Array([0xff, 0xd8, 0xff, 0xd9]),
    width: 1080,
    height: 1350,
    size: 400_000,
    uploadedAt: '2026-11-29T10:00:00.000Z',
    uploadedBy: 'a@example.com',
    selectedOrder: null,
    usedByPostId: null,
    ...overrides,
  };
}
