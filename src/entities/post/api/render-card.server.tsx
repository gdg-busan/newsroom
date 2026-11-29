import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';
import sharp from 'sharp';
import type { CardTheme } from '@/entities/event/@x/post';
import type { CardFacts } from '../model/card-facts';
import type { CardLayout } from '../model/card-layout';
import type { Slide } from '../model/schema';
import { CARD_SIZE, CardTemplate } from '../ui/card-template';

const read = (path: string) => readFile(join(process.cwd(), 'public', path));
const dataUrl = (buf: Buffer) => `data:image/png;base64,${buf.toString('base64')}`;

// 글꼴과 로고는 서버 인스턴스마다 한 번만 읽는다. 실패하면 다음 요청에서 다시 읽는다.
let assets: ReturnType<typeof loadAssets> | undefined;
async function loadAssets() {
  const [regular, bold, lockup, mark] = await Promise.all([
    read('fonts/Pretendard-Regular.otf'),
    read('fonts/Pretendard-Bold.otf'),
    // 락업 파일은 둘레 여백이 넓어 투명한 가장자리를 잘라 글자를 키운다.
    read('brand/gdg-busan-lockup.png').then((b) =>
      sharp(b).trim().png().toBuffer({ resolveWithObject: true }),
    ),
    read('brand/gdg-busan-mark.png'),
  ]);
  return {
    fonts: [
      { name: 'Pretendard', data: regular, weight: 400 as const },
      { name: 'Pretendard', data: bold, weight: 700 as const },
    ],
    logo: {
      lockup: dataUrl(lockup.data),
      lockupRatio: lockup.info.height / lockup.info.width,
      mark: dataUrl(mark),
    },
  };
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
  assets ??= loadAssets();
  const { fonts, logo } = await assets.catch((e) => {
    assets = undefined;
    throw e;
  });
  const { photoJpeg, ...rest } = props;
  const photoSrc = photoJpeg && `data:image/jpeg;base64,${photoJpeg.toString('base64')}`;
  const image = await new ImageResponse(
    <CardTemplate {...rest} photoSrc={photoSrc} logo={logo} />,
    { ...CARD_SIZE, fonts },
  ).arrayBuffer();
  return sharp(Buffer.from(image)).jpeg({ quality: 90 }).toBuffer();
}
