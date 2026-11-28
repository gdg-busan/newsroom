// @vitest-environment node
import { expect, test } from 'vitest';
import { renderCardJpeg } from './render-card.server';

const base = { color: 'blue', slug: 'GDG Busan · 2026.11.21 · DevFest Busan', total: 5 } as const;

test('카드를 1080×1350 JPEG로 그린다', async () => {
  const sharp = (await import('sharp')).default;
  const long = '아주 긴 제목이 세 줄을 넘어가도 카드 안에 들어가야 합니다 '.repeat(4);
  const out = await renderCardJpeg({
    ...base,
    index: 2,
    slide: { title: long, body: '본문 '.repeat(200), alt: 'a' },
  });
  expect([...out.subarray(0, 2)]).toEqual([0xff, 0xd8]);
  const meta = await sharp(out).metadata();
  expect([meta.format, meta.width, meta.height]).toEqual(['jpeg', 1080, 1350]);
}, 60_000);
