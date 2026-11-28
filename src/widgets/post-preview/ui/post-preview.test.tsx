import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import { makePost } from '@/entities/post';
import { PostPreview } from './post-preview';

afterEach(cleanup);

const post = makePost();
const urls = ['/c/0', '/c/1', '/c/2', '/c/3', '/c/4'];

test('카드마다 이미지 대체 텍스트와 번호가 붙은 받기 링크를 둔다', () => {
  render(<PostPreview post={post} cardUrls={urls} />);
  const items = within(screen.getByRole('list', { name: '카드 목록' })).getAllByRole('listitem');
  expect(items).toHaveLength(3);
  post.content?.instagram.slides.forEach((slide, i) => {
    expect(within(items[i]).getByAltText(slide.alt)).toHaveAttribute('src', urls[i]);
    const link = screen.getByRole('link', { name: `${i + 1}번 카드 이미지 받기` });
    expect(link).toHaveAttribute('href', urls[i]);
    expect(link).toHaveAttribute('download');
  });
});

test('복사하면 결과를 status로 알린다', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<PostPreview post={post} cardUrls={urls} />);
  expect(screen.getByRole('status')).toHaveTextContent('');
  await user.click(screen.getByRole('button', { name: '캡션 복사' }));
  expect(writeText).toHaveBeenLastCalledWith('캡션');
  expect(screen.getByRole('status')).toHaveTextContent('캡션을 복사했습니다');
  await user.click(screen.getByRole('button', { name: '스레드 본문 복사' }));
  expect(writeText).toHaveBeenLastCalledWith('스레드 글');
  await user.click(screen.getAllByRole('button', { name: '대체 텍스트 복사' })[1]);
  expect(writeText).toHaveBeenLastCalledWith(post.content?.instagram.slides[1].alt);
});

test('복사에 실패하면 실패를 알린다', async () => {
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('x')) },
    configurable: true,
  });
  render(<PostPreview post={post} cardUrls={urls} />);
  await user.click(screen.getByRole('button', { name: '캡션 복사' }));
  expect(screen.getByRole('status')).toHaveTextContent('복사하지 못했습니다');
});

test('내용이 없으면 안내만 보인다', () => {
  render(<PostPreview post={makePost({ content: null })} cardUrls={[]} />);
  expect(screen.getByText('아직 만든 내용이 없습니다')).toBeInTheDocument();
});
