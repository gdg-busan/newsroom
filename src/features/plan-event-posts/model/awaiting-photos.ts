import type { Event } from '@/entities/event';

/** 앨범 링크는 있는데 고른 사진이 없으면 후기 글은 사진을 기다린다(명세 §5 「자동 계획과의 관계」). */
export const awaitingPhotos = (event: Event, photos: { selectedOrder: number | null }[]) =>
  event.review.albumUrl.trim() !== '' && !photos.some((p) => p.selectedOrder !== null);
