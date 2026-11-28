import { notFound } from 'next/navigation';

// 알 수 없는 주소를 `(operator)/not-found.tsx`로 보내 화면 틀 안에서 404를 그린다.
export default function Page() {
  notFound();
}
