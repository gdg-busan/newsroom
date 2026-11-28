'use client';

import { signOut } from 'firebase/auth';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { getClientAuth } from '@/shared/lib/firebase';

const LINKS = [
  { href: '/events', label: '행사' },
  { href: '/calendar', label: '캘린더' },
  { href: '/settings', label: '설정' },
];

export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();

  return (
    <header>
      <p>GDG 부산 편집실</p>
      <nav aria-label="주요 메뉴">
        <ul>
          {LINKS.map(({ href, label }) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={
                  pathname === href || pathname.startsWith(`${href}/`) ? 'page' : undefined
                }
              >
                {label}
              </Link>
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={() => signOut(getClientAuth()).then(() => router.replace('/login'))}
            >
              로그아웃
            </button>
          </li>
        </ul>
      </nav>
    </header>
  );
}
