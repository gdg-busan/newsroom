import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test } from 'vitest';
import { Panel } from './panel';

afterEach(cleanup);

test('Panel은 제목을 이름으로 가진 region이고 actions를 그린다', () => {
  render(
    <Panel
      title="기본 정보"
      description="행사 이름을 적습니다"
      actions={<button type="button">편집</button>}
    >
      <p>본문</p>
    </Panel>,
  );
  const region = screen.getByRole('region', { name: '기본 정보' });
  expect(region).toHaveTextContent('본문');
  expect(region).toHaveTextContent('행사 이름을 적습니다');
  expect(screen.getByRole('button', { name: '편집' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 2, name: '기본 정보' })).toBeInTheDocument();
});
