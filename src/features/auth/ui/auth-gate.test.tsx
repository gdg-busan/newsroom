import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { OperatorState } from '../model/use-operator';
import { AuthGate } from './auth-gate';

const replace = vi.fn();
let state: OperatorState = { status: 'denied' };

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
vi.mock('@/shared/lib/firebase', () => ({ getClientAuth: () => ({}) }));
vi.mock('firebase/auth', () => ({ signOut: vi.fn(() => Promise.resolve()) }));
vi.mock('../model/use-operator', () => ({ useOperator: () => state }));

afterEach(() => {
  cleanup();
  replace.mockClear();
});

test('denied 뒤 signedOut이 되어도 /login?denied=1로 한 번만 이동한다', async () => {
  state = { status: 'denied' };
  const { rerender } = render(<AuthGate>x</AuthGate>);
  await Promise.resolve();
  state = { status: 'signedOut' };
  rerender(<AuthGate>x</AuthGate>);
  await Promise.resolve();
  expect(replace.mock.calls).toEqual([['/login?denied=1']]);
});

test('처음부터 signedOut이면 /login으로 이동한다', () => {
  state = { status: 'signedOut' };
  render(<AuthGate>x</AuthGate>);
  expect(replace.mock.calls).toEqual([['/login']]);
});

test('확인 중에도 머리글·main·스켈레톤을 그리고 글자만 찍지 않는다', () => {
  state = { status: 'loading' };
  render(<AuthGate>x</AuthGate>);
  expect(screen.getByRole('banner')).toBeInTheDocument();
  expect(screen.getByRole('main')).toBeInTheDocument();
  expect(screen.getByRole('status')).toBeInTheDocument();
  expect(screen.queryByText('확인하는 중입니다', { selector: 'p' })).toBeNull();
});

test('운영진이면 children을 그대로 그린다', () => {
  state = { status: 'ok', email: 'a@b.c', getIdToken: async () => '' };
  render(<AuthGate>본문</AuthGate>);
  expect(screen.getByText('본문')).toBeInTheDocument();
  expect(screen.queryByRole('status')).toBeNull();
});

test('머리글만 지키는 자리(없는 주소)에서는 확인 중에도 main을 그리지 않는다', () => {
  state = { status: 'loading' };
  render(<AuthGate fallback="header">x</AuthGate>);
  expect(screen.getByRole('banner')).toBeInTheDocument();
  expect(screen.queryByRole('main')).toBeNull();
  expect(screen.queryByText('x')).toBeNull();
});
