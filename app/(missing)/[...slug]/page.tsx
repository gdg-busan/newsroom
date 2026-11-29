import { notFound } from 'next/navigation';

// 알 수 없는 주소를 `(missing)/not-found.tsx`로 보내 화면 틀 안에서 404(상태 코드 404)를 그린다.
export default function Page() {
  notFound();
}
