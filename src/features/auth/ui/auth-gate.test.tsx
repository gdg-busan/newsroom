import { cleanup, render } from '@testing-library/react';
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
