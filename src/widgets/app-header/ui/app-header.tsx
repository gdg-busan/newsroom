'use client';

import { signOut } from 'firebase/auth';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { seoulDateLine } from '@/shared/lib/date';
import { getClientAuth } from '@/shared/lib/firebase';
import { Button } from '@/shared/ui/button';

const LINKS = [
  { href: '/', label: '오늘' },
  { href: '/posts', label: '글' },
  { href: '/events', label: '행사' },
  { href: '/meetings', label: '회의' },
  { href: '/calendar', label: '달력' },
  { href: '/surveys', label: '만족도' },
  { href: '/settings', label: '설정' },
];

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  // AuthGate 안에서만 그려지므로 로그인한 사용자가 있다.
  const user = getClientAuth().currentUser;

  return (
    <header className="border-b border-line px-4 sm:px-10">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 sm:h-16 sm:py-0">
        <div className="flex items-baseline gap-4">
          <p className="font-serif text-[22px] font-bold tracking-[-0.02em]">GDG 부산 편집실</p>
          <p className="font-mono text-[13px] text-muted">
            <time dateTime={new Date().toISOString()}>{seoulDateLine(new Date())}</time>
          </p>
        </div>
        <div className="flex items-center gap-4 text-sm">
          {/* ponytail: GDG 키트 로고 파일을 받으면 이미지로 바꾼다. */}
          <span className="font-semibold">GDG Busan</span>
          {user && <span>{user.displayName ?? user.email}</span>}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => signOut(getClientAuth()).then(() => router.replace('/login'))}
          >
            로그아웃
          </Button>
        </div>
      </div>
      <nav aria-label="주요 메뉴">
        <ul className="flex gap-7 text-sm">
          {LINKS.map(({ href, label }) => {
            const active =
              href === '/'
                ? pathname === '/'
                : pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={href}>
                <Link
                  href={href}
                  aria-current={active ? 'page' : undefined}
                  className={
                    active
                      ? 'inline-block border-b-2 border-focus py-2.5 font-bold text-ink'
                      : 'inline-block border-b-2 border-transparent py-2.5 text-muted underline-offset-4 hover:text-ink hover:underline'
                  }
                >
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
}
