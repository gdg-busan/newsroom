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

test('사진 카드는 사진 1~4장을 위아래·위 하나 아래 둘·2×2로 나눠 그린다', async () => {
  const colors = { r: '#ff0000', g: '#00ff00', b: '#0000ff', y: '#ffff00' };
  const photo = (background: string) =>
    sharp({ create: { width: 800, height: 600, channels: 3, background } })
      .jpeg()
      .toBuffer();
  const [r, g, b, y] = await Promise.all(Object.values(colors).map(photo));
  // 사진 칸(872×960)의 네 사분면 가운데: 왼쪽 위, 오른쪽 위, 왼쪽 아래, 오른쪽 아래.
  const points = [
    [318, 340],
    [762, 340],
    [318, 828],
    [762, 828],
  ];
  const nearest = (px: number[]) =>
    Object.entries(colors).find(([, hex]) =>
      [1, 3, 5].every((at, c) => Math.abs(Number.parseInt(hex.slice(at, at + 2), 16) - px[c]) < 60),
    )?.[0];
  const cells = async (extraPhotoJpegs: Buffer[]) => {
    const out = await renderCardJpeg({
      slide: { title: '', body: '가상 사진 설명', alt: 'a' },
      index: 1,
      total: 4,
      theme: 'buildWithAi',
      layout: 'photo',
      facts,
      photoJpeg: r,
      extraPhotoJpegs,
    });
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    return points
      .map(([x, yy]) =>
        nearest([...data.subarray((yy * info.width + x) * 3, (yy * info.width + x) * 3 + 3)]),
      )
      .join('');
  };
  expect(await cells([])).toBe('rrrr');
  expect(await cells([g])).toBe('rrgg');
  expect(await cells([g, b])).toBe('rrgb');
  expect(await cells([g, b, y])).toBe('rgby');
}, 60_000);
