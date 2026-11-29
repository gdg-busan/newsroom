// @vitest-environment node
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { CARD_THEMES } from '@/entities/event/@x/post';
import { CARD_LAYOUTS } from '../model/card-layout';
import { renderCardJpeg } from './render-card.server';

const facts = {
  year: '2026',
  dateLine: '12월 12일 (토)',
  timeLine: '14:00',
  venue: '가상홀 3층',
  audience: '주니어 개발자',
  capacity: '40명',
  signup: { hasLink: true, closes: '12월 5일 (토)' },
  dday: 5,
  eventName: '가상 빌더 데이',
  stats: [
    { label: '신청', value: '40' },
    { label: '만족도 / 5', value: '4.8' },
  ],
};

const size = async (out: Buffer) => {
  const meta = await sharp(out).metadata();
  return [meta.format, meta.width, meta.height];
};

test('긴 글도 1080×1350 JPEG로 그린다', async () => {
  const long = '아주 긴 제목이 세 줄을 넘어가도 카드 안에 들어가야 합니다 '.repeat(4);
  const out = await renderCardJpeg({
    slide: { title: long, body: '본문 '.repeat(200), alt: 'a' },
    index: 2,
    total: 5,
    theme: 'buildWithAi',
    layout: 'body',
    facts: {},
  });
  expect([...out.subarray(0, 2)]).toEqual([0xff, 0xd8]);
  expect(await size(out)).toEqual(['jpeg', 1080, 1350]);
}, 60_000);

describe('틀 8종 × 테마 3종', async () => {
  const photoJpeg = await sharp({
    create: { width: 1080, height: 1350, channels: 3, background: '#888888' },
  })
    .jpeg()
    .toBuffer();
  for (const theme of CARD_THEMES)
    for (const layout of CARD_LAYOUTS)
      test(`${theme} · ${layout}`, async () => {
        const out = await renderCardJpeg({
          slide: { title: '같이 만들어요', body: '가상 행사 본문입니다.', alt: 'a' },
          index: 1,
          total: 6,
          theme,
          layout,
          facts,
          photoJpeg,
        });
        expect(await size(out)).toEqual(['jpeg', 1080, 1350]);
      }, 60_000);
});
