import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { StatusTag } from './status-tag';

afterEach(cleanup);

test('상태 표시는 아이콘을 숨기고 글자로 상태를 말한다', () => {
  render(<StatusTag tone="needsRecheck" label="재확인 필요" />);
  expect(screen.getByText('재확인 필요')).toBeInTheDocument();
  expect(document.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
});
