import { Google_Sans_Code, Noto_Serif_KR } from 'next/font/google';
import localFont from 'next/font/local';

/** 본문·화면 제목. */
export const pretendard = localFont({
  src: '../public/fonts/PretendardVariable.woff2',
  weight: '45 920',
  display: 'swap',
  variable: '--font-pretendard',
});

/** 제호 전용. 한글 subset이 없어 미리 불러오지 않는다. */
export const notoSerifKr = Noto_Serif_KR({
  weight: ['700'],
  preload: false,
  display: 'swap',
  variable: '--font-noto-serif-kr',
});

/** 날짜·쪽 번호·글자 수. */
export const googleSansCode = Google_Sans_Code({
  subsets: ['latin'],
  display: 'swap',
  // next/font에 이 글꼴의 대체 글꼴 보정값이 없어 보정을 끄고 대체 글꼴을 직접 정한다.
  adjustFontFallback: false,
  fallback: ['ui-monospace', 'monospace'],
  variable: '--font-google-sans-code',
});
