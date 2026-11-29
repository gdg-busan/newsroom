import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test, vi } from 'vitest';
import type { Post } from '@/entities/post';
import { makePost, samplePhotoContent } from '@/entities/post';
import { PostPreview, useCopyNotice } from './post-preview';

// 페이지처럼 복사 안내 `role="status"`를 하나 두고 미리보기에 복사를 넘긴다.
function Preview({ post, cardUrls }: { post: Post; cardUrls: string[] }) {
  const { notice, copy } = useCopyNotice();
  return (
    <>
      <p role="status">{notice}</p>
      <PostPreview post={post} cardUrls={cardUrls} onCopy={copy} />
    </>
  );
}

afterEach(cleanup);

const post = makePost();
const urls = ['/c/0?sig=a', '/c/1?sig=a', '/c/2?sig=a', '/c/3?sig=a', '/c/4?sig=a'];
// 글을 고치면 같은 주소여도 다시 받도록 저장 시각을 붙인다.
const withV = (u: string) => `${u}&v=${encodeURIComponent(makePost().updatedAt ?? '')}`;

test('카드마다 이미지 대체 텍스트와 번호가 붙은 받기 링크를 둔다', () => {
  render(<Preview post={post} cardUrls={urls} />);
  const items = within(screen.getByRole('list', { name: '카드 목록' })).getAllByRole('listitem');
  expect(items).toHaveLength(3);
  post.content?.instagram.slides.forEach((slide, i) => {
    expect(within(items[i]).getByAltText(slide.alt)).toHaveAttribute('src', withV(urls[i]));
    const link = screen.getByRole('link', { name: `${i + 1}번 카드 이미지 받기` });
    expect(link).toHaveAttribute('href', urls[i]);
    expect(link).toHaveAttribute('download');
  });
});

test('복사하면 결과를 status로 알린다', async () => {
  const user = userEvent.setup();
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  render(<Preview post={post} cardUrls={urls} />);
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
  render(<Preview post={post} cardUrls={urls} />);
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
  render(<Preview post={post} cardUrls={urls} />);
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
  render(<Preview post={post} cardUrls={urls} />);
  await user.click(screen.getByRole('button', { name: '캡션 복사' }));
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('복사하지 못했습니다'));
});

test('내용이 없으면 안내만 보인다', () => {
  render(<Preview post={makePost({ content: null })} cardUrls={[]} />);
  expect(screen.getByText('아직 만든 내용이 없습니다')).toBeInTheDocument();
});

test('게시 전 사진 카드는 카드 주소로 사진을 보인다', () => {
  render(<Preview post={makePost({ content: samplePhotoContent() })} cardUrls={urls} />);
  expect(screen.getAllByAltText('발표자가 화면 앞에서 설명하는 행사 사진')[0]).toHaveAttribute(
    'src',
    withV(urls[1]),
  );
});

test('게시 완료 글의 사진 카드는 이미지 대신 지운 사실과 게시물 링크를 보인다', () => {
  const posted = makePost({
    status: 'posted',
    content: samplePhotoContent(),
    publishedUrls: { instagram: 'https://www.instagram.com/p/example' },
  });
  render(<Preview post={posted} cardUrls={urls} />);
  const items = within(screen.getByRole('list', { name: '카드 목록' })).getAllByRole('listitem');
  expect(within(items[0]).getByRole('img')).toHaveAttribute('src', withV(urls[0]));
  for (const i of [1, 2]) {
    expect(within(items[i]).queryByRole('img')).toBeNull();
    expect(within(items[i]).getByText('게시 후 사진을 지웠습니다')).toBeInTheDocument();
    expect(within(items[i]).getByRole('link', { name: '게시물 보기' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/p/example',
    );
    expect(within(items[i]).queryByText(`${i + 1}번 카드 이미지 받기`)).toBeNull();
  }
});
