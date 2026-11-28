import { createHmac, timingSafeEqual } from 'node:crypto';
import { appBaseUrl, cardSigningSecret } from '@/shared/config/env.server';

/** 카드 주소 서명. 슬라이드 번호는 0부터 센다. */
export function signCard(postId: string, slide: number, secret: string): string {
  return createHmac('sha256', secret).update(`${postId}:${slide}`).digest('hex');
}

export function verifyCard(postId: string, slide: number, sig: string, secret: string): boolean {
  const expected = Buffer.from(signCard(postId, slide, secret));
  const given = Buffer.from(sig);
  // timingSafeEqual은 길이가 다르면 던지므로 먼저 거른다.
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/** Instagram이 가져가는 공개 주소. 서버에서만 만든다. */
export function cardUrl(postId: string, slide: number): string {
  const sig = signCard(postId, slide, cardSigningSecret());
  return `${appBaseUrl()}/api/cards/${postId}/${slide}?sig=${sig}`;
}
