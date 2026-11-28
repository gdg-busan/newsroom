import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { EventColor } from '@/shared/ui/event-color';
import type { Slide } from '../model/schema';
import { CARD_SIZE, CardTemplate } from '../ui/card-template';

const font = (file: string) => readFile(join(process.cwd(), 'public/fonts', file));

// 서버 인스턴스마다 한 번만 읽는다. 실패하면 다음 요청에서 다시 읽는다.
let fonts: ReturnType<typeof loadFonts> | undefined;
async function loadFonts() {
  const [serif, pretendard, mono] = await Promise.all([
    font('SourceHanSerifKR-Bold.otf'),
    font('Pretendard-Regular.otf'),
    font('GoogleSansCode-Regular.ttf'),
  ]);
  return [
    { name: 'Source Han Serif KR', data: serif, weight: 700 as const },
    { name: 'Pretendard', data: pretendard, weight: 400 as const },
    { name: 'Google Sans Code', data: mono, weight: 400 as const },
  ];
}

/** 카드 한 장을 1080×1350 JPEG(품질 90)로 그린다. Instagram 게시 API가 JPEG만 받는다. */
export async function renderCardJpeg(props: {
  slide: Slide;
  index: number;
  total: number;
  color: EventColor;
  slug: string;
}): Promise<Buffer> {
  fonts ??= loadFonts();
  const loaded = await fonts.catch((e) => {
    fonts = undefined;
    throw e;
  });
  const png = await new ImageResponse(<CardTemplate {...props} />, {
    ...CARD_SIZE,
    fonts: loaded,
  }).arrayBuffer();
  return sharp(Buffer.from(png)).jpeg({ quality: 90 }).toBuffer();
}
