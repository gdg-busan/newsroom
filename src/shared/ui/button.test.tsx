import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Button } from './button';

afterEach(cleanup);

test('aria-disabled 버튼도 disabled처럼 보이는 스타일을 가진다', () => {
  render(
    <Button type="button" variant="outline" aria-disabled="true">
      막힘
    </Button>,
  );
  const cls = screen.getByRole('button', { name: '막힘' }).className;
  for (const c of [
    'aria-disabled:cursor-not-allowed',
    'aria-disabled:bg-line',
    'aria-disabled:text-muted',
    'aria-disabled:hover:bg-line',
  ])
    expect(cls).toContain(c);
});
