import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: '찾을 수 없는 화면 | GDG 부산 편집실',
  robots: { index: false, follow: false },
};

export default function NotFound() {
  return (
    <div className="grid max-w-xl justify-items-start gap-4">
      <h1>찾을 수 없는 화면입니다</h1>
      <p className="text-muted">주소가 바뀌었거나 없는 화면입니다.</p>
      <Link href="/">오늘로 가기</Link>
    </div>
  );
}
