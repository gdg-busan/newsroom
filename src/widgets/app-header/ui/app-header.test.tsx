import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { AppHeader } from './app-header';

vi.mock('next/navigation', () => ({
  usePathname: () => '/events/e1',
  useRouter: () => ({ replace: vi.fn() }),
}));
vi.mock('@/shared/lib/firebase', () => ({ getClientAuth: () => ({}) }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn() }));

afterEach(cleanup);

test('header와 nav 랜드마크가 있다', () => {
  render(<AppHeader />);
  expect(screen.getByRole('banner')).toBeInTheDocument();
  expect(screen.getByRole('navigation')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '로그아웃' })).toBeInTheDocument();
});

test('현재 경로의 링크에만 aria-current="page"가 붙는다', () => {
  render(<AppHeader />);
  expect(screen.getByRole('link', { name: '행사' })).toHaveAttribute('aria-current', 'page');
  expect(screen.getByRole('link', { name: '달력' })).not.toHaveAttribute('aria-current');
});

test('「오늘」 링크는 `/`에만 현재 화면으로 표시된다', () => {
  render(<AppHeader />);
  expect(screen.getByRole('link', { name: '오늘' })).toHaveAttribute('href', '/');
  expect(screen.getByRole('link', { name: '오늘' })).not.toHaveAttribute('aria-current');
});

test('「글」 메뉴는 「오늘」 바로 뒤에 있다', () => {
  render(<AppHeader />);
  const names = screen.getAllByRole('link').map((l) => l.textContent);
  expect(names.slice(0, 2)).toEqual(['오늘', '글']);
  expect(screen.getByRole('link', { name: '글' })).toHaveAttribute('href', '/posts');
});

test('메뉴 순서는 오늘·글·행사·회의·달력·만족도·설정이다', () => {
  render(<AppHeader />);
  expect(screen.getAllByRole('link').map((l) => l.textContent)).toEqual([
    '오늘',
    '글',
    '행사',
    '회의',
    '달력',
    '만족도',
    '설정',
  ]);
  expect(screen.getByRole('link', { name: '회의' })).toHaveAttribute('href', '/meetings');
  expect(screen.getByRole('link', { name: '달력' })).toHaveAttribute('href', '/calendar');
  expect(screen.getByRole('link', { name: '만족도' })).toHaveAttribute('href', '/surveys');
});
