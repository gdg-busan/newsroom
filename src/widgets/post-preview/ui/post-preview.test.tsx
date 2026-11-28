import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('캡션을 복사했습니다'));
  await user.click(screen.getByRole('button', { name: '2번 카드 대체 텍스트 복사' }));
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent('2번 카드 대체 텍스트를 복사했습니다'),
  );
  await user.click(screen.getByRole('button', { name: '스레드 본문 복사' }));
  expect(writeText).toHaveBeenLastCalledWith('스레드 글');
  await waitFor(() =>
    expect(screen.getByRole('status')).toHaveTextContent('스레드 본문을 복사했습니다'),
  );
  await user.click(screen.getByRole('button', { name: '2번 카드 대체 텍스트 복사' }));
  expect(writeText).toHaveBeenLastCalledWith(post.content?.instagram.slides[1].alt);
});

test('같은 복사를 다시 하면 상태를 비웠다가 다시 알린다', async () => {
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockResolvedValue(undefined) },
    configurable: true,
  });
  render(<PostPreview post={post} cardUrls={urls} />);
  const status = screen.getByRole('status');
  const seen: string[] = [];
  new MutationObserver(() => seen.push(status.textContent ?? '')).observe(status, {
    childList: true,
    characterData: true,
    subtree: true,
  });
  await user.click(screen.getByRole('button', { name: '캡션 복사' }));
  await user.click(screen.getByRole('button', { name: '캡션 복사' }));
  await waitFor(() => expect(status).toHaveTextContent('캡션을 복사했습니다'));
  expect(seen).toContain('');
});

test('클릭 핸들러 안에서 바로 클립보드에 쓴다', async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<PostPreview post={post} cardUrls={urls} />);
  // 이벤트 디스패치가 끝난 직후(타이머 전)에 이미 호출돼 있어야 한다.
  fireEvent.click(screen.getByRole('button', { name: '캡션 복사' }));
  expect(writeText).toHaveBeenCalledWith('캡션');
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('캡션을 복사했습니다'));
});

test('복사에 실패하면 실패를 알린다', async () => {
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: vi.fn().mockRejectedValue(new Error('x')) },
    configurable: true,
  });
  render(<PostPreview post={post} cardUrls={urls} />);
  await user.click(screen.getByRole('button', { name: '캡션 복사' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('복사하지 못했습니다'));
});

test('내용이 없으면 안내만 보인다', () => {
  render(<PostPreview post={makePost({ content: null })} cardUrls={[]} />);
  expect(screen.getByText('아직 만든 내용이 없습니다')).toBeInTheDocument();
});
