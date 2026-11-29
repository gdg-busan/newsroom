import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { CardTheme } from '@/entities/event/@x/post';
import type { CardFacts } from '../model/card-facts';
import type { CardLayout } from '../model/card-layout';
import type { Slide } from '../model/schema';
import { CARD_SIZE, CardTemplate } from '../ui/card-template';

const font = (file: string) => readFile(join(process.cwd(), 'public/fonts', file));

// 서버 인스턴스마다 한 번만 읽는다. 실패하면 다음 요청에서 다시 읽는다.
let fonts: ReturnType<typeof loadFonts> | undefined;
async function loadFonts() {
  const [regular, bold] = await Promise.all([
    font('Pretendard-Regular.otf'),
    font('Pretendard-Bold.otf'),
  ]);
  return [
    { name: 'Pretendard', data: regular, weight: 400 as const },
    { name: 'Pretendard', data: bold, weight: 700 as const },
  ];
}

/**
 * 카드 한 장을 1080×1350 JPEG(품질 90)로 그린다. Instagram 게시 API가 JPEG만 받는다.
 * 사진 틀은 `photoJpeg`를 패널 안에 그린다.
 */
export async function renderCardJpeg(props: {
  slide: Slide;
  index: number;
  total: number;
  theme: CardTheme;
  layout: CardLayout;
  facts: CardFacts;
  photoJpeg?: Buffer;
}): Promise<Buffer> {
  fonts ??= loadFonts();
  const loaded = await fonts.catch((e) => {
    fonts = undefined;
    throw e;
  });
  const { photoJpeg, ...rest } = props;
  const photoSrc = photoJpeg && `data:image/jpeg;base64,${photoJpeg.toString('base64')}`;
  const png = await new ImageResponse(<CardTemplate {...rest} photoSrc={photoSrc} />, {
    ...CARD_SIZE,
    fonts: loaded,
  }).arrayBuffer();
  return sharp(Buffer.from(png)).jpeg({ quality: 90 }).toBuffer();
}
