import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/utils';

type Props = {
  /** 목차 `nav`의 접근 가능한 이름. */
  label: string;
  /** `[섹션 id, 목차 글자]`. */
  sections: readonly (readonly [string, string])[];
  children: ReactNode;
  className?: string;
};

/**
 * 긴 화면의 섹션 목차와 본문. 넓은 화면은 왼쪽에 붙어 있는 목차, 좁은 화면은 접히는 「섹션 바로가기」다.
 * 본문의 `section`은 목차로 이동했을 때 위 여백을 둔다.
 */
export function SectionIndex({ label, sections, children, className }: Props) {
  const list = (
    <ul className="grid gap-1 text-sm">
      {sections.map(([id, text]) => (
        <li key={id}>
          <a href={`#${id}`} className="block py-1 underline-offset-2 hover:underline">
            {text}
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <div className={cn('grid gap-x-10 gap-y-6 lg:grid-cols-[11rem_minmax(0,1fr)]', className)}>
      <nav aria-label={label} className="lg:sticky lg:top-6 lg:self-start">
        <details className="lg:hidden">
          <summary className="cursor-pointer py-1 text-sm font-semibold">섹션 바로가기</summary>
          {list}
        </details>
        <div className="hidden lg:block">{list}</div>
      </nav>
      <div className="grid min-w-0 content-start gap-10 [&_section]:scroll-mt-6">{children}</div>
    </div>
  );
}
