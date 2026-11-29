import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { makeReviewPhoto, type ReviewPhoto } from '@/entities/review-photo';

let photos: ReviewPhoto[] = [];
const uploadPhoto = vi.fn();
const updateSelection = vi.fn();
const compressPhoto = vi.fn();
const readPhotoFull = vi.fn();

vi.mock('@/entities/review-photo', async (orig) => ({
  ...(await orig<typeof import('@/entities/review-photo')>()),
  subscribePhotos: (_id: string, onData: (p: ReviewPhoto[]) => void) => {
    setTimeout(() => onData(photos), 0);
    return () => {};
  },
  uploadPhoto: (...a: unknown[]) => uploadPhoto(...a),
  updateSelection: (...a: unknown[]) => updateSelection(...a),
  readPhotoFull: (...a: unknown[]) => readPhotoFull(...a),
}));
vi.mock('@/shared/lib/id-token', () => ({ getIdTokenOrThrow: async () => 'token' }));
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
  // 「앨범에서 고르기」의 결과 알림 영역도 늘 있으므로 글자로 찾는다.
  expect(screen.getByText('사진 1장을 올렸습니다.')).toHaveAttribute('role', 'status');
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

test('「사진 올리기」로 올리는 동안에는 「앨범에서 고르기」를 막는다', async () => {
  const user = userEvent.setup();
  let finish: (v: unknown) => void = () => {};
  compressPhoto.mockReturnValue(new Promise((r) => (finish = r)));
  const { container } = renderGrid();
  await screen.findByText('고른 사진 2장 / 올린 사진 5장');
  await user.upload(container.querySelector('input[type="file"]') as HTMLInputElement, [
    new File(['a'], 'a.jpg', { type: 'image/jpeg' }),
  ]);
  expect(screen.getByRole('button', { name: '앨범에서 고르기' })).toHaveAttribute(
    'aria-disabled',
    'true',
  );
  finish({ full: new Blob(['f']), thumb: new Blob(['t']) });
  await screen.findByText('사진 1장을 올렸습니다.');
  expect(screen.getByRole('button', { name: '앨범에서 고르기' })).not.toHaveAttribute(
    'aria-disabled',
  );
});

test('앨범에서 가져오는 동안에는 「사진 올리기」를 막는다', async () => {
  const user = userEvent.setup();
  let release: (r: Response) => void = () => {};
  const fetchMock = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        photos: [{ id: 'a1', thumbUrl: 'https://example.test/t1' }],
        hasMore: false,
      }),
    )
    .mockReturnValueOnce(new Promise((r) => (release = r)));
  vi.stubGlobal('fetch', fetchMock);
  compressPhoto.mockResolvedValue({ full: new Blob(['f']), thumb: new Blob(['t']) });
  try {
    renderGrid();
    await screen.findByText('고른 사진 2장 / 올린 사진 5장');
    await user.click(screen.getByRole('button', { name: '앨범에서 고르기' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: '사진 1' }));
    await user.click(within(dialog).getByRole('button', { name: '가져오기' }));
    expect(screen.getByRole('button', { name: '사진 올리기', hidden: true })).toBeDisabled();
    release(new Response(new Uint8Array([1]), { headers: { 'Content-Type': 'image/jpeg' } }));
    await screen.findByText('사진 1장을 올렸습니다.');
    expect(screen.getByRole('button', { name: '사진 올리기' })).toBeEnabled();
  } finally {
    vi.unstubAllGlobals();
  }
});

test('크게 보기는 원본을 읽어 보이고, 넘기며 고르거나 풀면 칸과 같게 저장한다', async () => {
  const user = userEvent.setup();
  readPhotoFull.mockResolvedValue(new Uint8Array([0xff, 0xd8]));
  renderGrid();
  await user.click(await screen.findByRole('button', { name: '사진 3 크게 보기' }));
  const viewer = await screen.findByRole('dialog', { name: '사진 3' });
  await waitFor(() => expect(readPhotoFull).toHaveBeenCalledWith({ eventId: 'e1', photoId: 'p2' }));
  await user.click(within(viewer).getByRole('button', { name: '고르기 풀기' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [{ id: 'p2', selectedOrder: null }]);
  await user.keyboard('{ArrowRight}');
  const next = await screen.findByRole('dialog', { name: '사진 4' });
  await user.click(within(next).getByRole('button', { name: '고르기' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [{ id: 'p3', selectedOrder: 2 }]);
});
