import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { makeReviewPhoto, type ReviewPhoto } from '@/entities/review-photo';

let photos: ReviewPhoto[] = [];
const uploadPhoto = vi.fn();
const updateSelection = vi.fn();
const compressPhoto = vi.fn();

vi.mock('@/entities/review-photo', async (orig) => ({
  ...(await orig<typeof import('@/entities/review-photo')>()),
  subscribePhotos: (_id: string, onData: (p: ReviewPhoto[]) => void) => {
    setTimeout(() => onData(photos), 0);
    return () => {};
  },
  uploadPhoto: (...a: unknown[]) => uploadPhoto(...a),
  updateSelection: (...a: unknown[]) => updateSelection(...a),
}));
vi.mock('../model/compress', () => ({ compressPhoto: (f: File) => compressPhoto(f) }));
vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { email: 'a@example.com' } }),
}));

import { ReviewPhotoGrid } from './review-photo-grid';

beforeAll(() => {
  URL.createObjectURL = () => 'blob:thumb';
  URL.revokeObjectURL = () => {};
});
beforeEach(() => {
  vi.clearAllMocks();
  photos = Array.from({ length: 5 }, (_, i) =>
    makeReviewPhoto({ id: `p${i}`, selectedOrder: i === 2 ? 2 : i === 4 ? 1 : null }),
  );
});
afterEach(cleanup);

const renderGrid = (hasAlbum = true) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReviewPhotoGrid eventId="e1" hasAlbum={hasAlbum} />
    </QueryClientProvider>,
  );

test('올린 사진과 고른 사진 수, 고른 순서를 사진 이름에 보인다', async () => {
  const { container } = renderGrid();
  expect(await screen.findByText('고른 사진 2장 / 올린 사진 5장')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '사진 올리기' })).toBeEnabled();
  const input = container.querySelector('input[type="file"]');
  expect(input).toHaveAttribute('accept', 'image/*');
  expect(input).toHaveAttribute('multiple');
  expect(screen.getByRole('button', { name: '사진 3, 2번째로 고름' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(screen.getByRole('button', { name: '사진 1' })).toHaveAttribute('aria-pressed', 'false');
});

test('사진을 누르면 다음 번호로 고르고, 앞으로·뒤로로 순서를 바꾼다', async () => {
  const user = userEvent.setup();
  renderGrid();
  await user.click(await screen.findByRole('button', { name: '사진 1' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [{ id: 'p0', selectedOrder: 3 }]);
  await user.click(screen.getByRole('button', { name: '앞으로 (사진 3)' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [
    { id: 'p2', selectedOrder: 1 },
    { id: 'p4', selectedOrder: 2 },
  ]);
  // 저장 응답(구독)이 오기 전에도 바뀐 번호로 다음 동작을 계산한다.
  await user.click(screen.getByRole('button', { name: '뒤로 (사진 5)' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [
    { id: 'p4', selectedOrder: 3 },
    { id: 'p0', selectedOrder: 2 },
  ]);
});

test('저장이 끝나기 전에 연달아 고르면 번호가 겹치지 않는다', async () => {
  const user = userEvent.setup();
  renderGrid();
  await user.click(await screen.findByRole('button', { name: '사진 1' }));
  await user.click(screen.getByRole('button', { name: '사진 2' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [{ id: 'p1', selectedOrder: 4 }]);
  expect(screen.getByRole('button', { name: '사진 2, 4번째로 고름' })).toBeInTheDocument();
});

test('8장을 고르면 더 고르지 않고 알린다', async () => {
  const user = userEvent.setup();
  photos = Array.from({ length: 9 }, (_, i) =>
    makeReviewPhoto({ id: `p${i}`, selectedOrder: i < 8 ? i + 1 : null }),
  );
  renderGrid();
  await user.click(await screen.findByRole('button', { name: '사진 9' }));
  expect(updateSelection).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent('사진은 8장까지 고를 수 있습니다.');
});

test('30장이면 올리기를 막는다', async () => {
  photos = Array.from({ length: 30 }, (_, i) => makeReviewPhoto({ id: `p${i}` }));
  renderGrid();
  expect(await screen.findByText('고른 사진 0장 / 올린 사진 30장')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '사진 올리기' })).toBeDisabled();
  expect(screen.getByText('한 행사에 사진은 30장까지 올릴 수 있습니다.')).toBeInTheDocument();
});

test('사진을 줄여 올리고, 줄이지 못한 사진은 이름을 알린다', async () => {
  const user = userEvent.setup();
  const full = new Blob(['f']);
  const thumb = new Blob(['t']);
  compressPhoto.mockImplementation(async (f: File) => {
    if (f.name === 'big.jpg') throw new Error('x');
    return { full, thumb };
  });
  const { container } = renderGrid();
  await screen.findByText('고른 사진 2장 / 올린 사진 5장');
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  await user.upload(input, [
    new File(['a'], 'ok.jpg', { type: 'image/jpeg' }),
    new File(['b'], 'big.jpg', { type: 'image/jpeg' }),
  ]);
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('사진을 줄이지 못했습니다: big.jpg'),
  );
  expect(uploadPhoto).toHaveBeenCalledTimes(1);
  expect(uploadPhoto).toHaveBeenCalledWith('e1', { full, thumb, by: 'a@example.com' });
  expect(screen.getByRole('status')).toHaveTextContent('사진 1장을 올렸습니다.');
});

test('남은 자리보다 많이 고르면 남은 만큼만 올린다', async () => {
  const user = userEvent.setup();
  photos = Array.from({ length: 29 }, (_, i) => makeReviewPhoto({ id: `p${i}` }));
  compressPhoto.mockResolvedValue({ full: new Blob(['f']), thumb: new Blob(['t']) });
  const { container } = renderGrid();
  await screen.findByText('고른 사진 0장 / 올린 사진 29장');
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, [
    new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
    new File(['b'], 'b.jpg', { type: 'image/jpeg' }),
  ]);
  await waitFor(() => expect(uploadPhoto).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('alert')).toHaveTextContent(
    '한 행사에 사진은 30장까지 올릴 수 있습니다.',
  );
});

test('「앨범에서 고르기」는 앨범 링크가 있고 사진 목록을 읽은 뒤에만 누를 수 있다', async () => {
  renderGrid(false);
  await screen.findByText('고른 사진 2장 / 올린 사진 5장');
  expect(screen.getByRole('button', { name: '앨범에서 고르기' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  cleanup();
  renderGrid(true);
  const album = screen.getByRole('button', { name: '앨범에서 고르기' });
  expect(album).toHaveAttribute('aria-disabled', 'true');
  await screen.findByText('고른 사진 2장 / 올린 사진 5장');
  expect(album).not.toHaveAttribute('aria-disabled');
});
