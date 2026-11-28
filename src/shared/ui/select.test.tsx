import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, expect, test } from 'vitest';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './select';

// jsdom에는 Radix Select가 여는 순간 부르는 scrollIntoView가 없다.
beforeAll(() => {
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(cleanup);

test('선택 항목은 키보드 포커스를 포커스 외곽선으로 보인다', () => {
  render(
    <Select open defaultValue="a">
      <SelectTrigger aria-label="항목">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="a">가</SelectItem>
      </SelectContent>
    </Select>,
  );
  const item = screen.getByRole('option', { name: '가' });
  expect(item).toHaveClass('focus:outline-2', 'focus:outline-focus');
  expect(item).not.toHaveClass('outline-hidden');
});
