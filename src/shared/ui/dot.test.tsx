import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Dot } from './dot';

afterEach(cleanup);

test('Dot은 장식이고 색을 받아 그린다', () => {
  const { container } = render(<Dot color="#1E1E1E" />);
  const el = container.firstElementChild as HTMLElement;
  expect(el).toHaveAttribute('aria-hidden', 'true');
  expect(el.style.backgroundColor).toBe('rgb(30, 30, 30)');
});
