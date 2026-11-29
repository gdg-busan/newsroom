import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Providers } from '@/app/providers';
import { notoSerifKr, pretendard } from './fonts';
import './globals.css';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // 좁은 화면의 아래 고정 바(글 상세 승인·반려)가 포커스된 요소를 가리지 않게 한다(WCAG 2.4.11).
    <html
      lang="ko"
      className={`${pretendard.variable} ${notoSerifKr.variable} max-lg:scroll-pb-[calc(72px+env(safe-area-inset-bottom))]`}
    >
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
