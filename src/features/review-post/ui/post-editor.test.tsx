import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { sampleContent } from '@/entities/post';
import { PostEditor } from './post-editor';

afterEach(cleanup);

const changed = () => {
  const c = sampleContent();
  c.instagram.caption = '다른 사람이 고친 캡션';
  return c;
};

test('고치지 않았으면 새 updatedAt의 내용으로 입력을 다시 채운다', () => {
  const { rerender } = render(
    <PostEditor content={sampleContent()} updatedAt="t1" onSave={vi.fn()} />,
  );
  rerender(<PostEditor content={changed()} updatedAt="t2" onSave={vi.fn()} />);
  expect(screen.getByLabelText('인스타그램 캡션')).toHaveValue('다른 사람이 고친 캡션');
});

test('고치던 중이면 덮어쓰지 않고 알린 뒤 「최신 내용 불러오기」로 바꾼다', async () => {
  const user = userEvent.setup();
  const { rerender } = render(
    <PostEditor content={sampleContent()} updatedAt="t1" onSave={vi.fn()} />,
  );
  await user.type(screen.getByLabelText('인스타그램 캡션'), ' 내가 쓰는 중');
  rerender(<PostEditor content={changed()} updatedAt="t2" onSave={vi.fn()} />);
  expect(screen.getByLabelText('인스타그램 캡션')).toHaveValue('캡션 내가 쓰는 중');
  expect(screen.getByRole('status')).toHaveTextContent('다른 사람이 이 글을 고쳤습니다');
  await user.click(screen.getByRole('button', { name: '최신 내용 불러오기' }));
  expect(screen.getByLabelText('인스타그램 캡션')).toHaveValue('다른 사람이 고친 캡션');
});
