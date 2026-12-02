import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makeReviewPhoto, type ReviewPhoto } from '@/entities/review-photo';

let photos: ReviewPhoto[] = [];
const uploadPhoto = vi.fn();
const updateSelection = vi.fn();
const compressPhoto = vi.fn();
const readPhotoFull = vi.fn();
const updateReviewPhotoCards = vi.fn();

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
vi.mock('@/entities/event', async (orig) => ({
  ...(await orig<typeof import('@/entities/event')>()),
  updateReviewPhotoCards: (...a: unknown[]) => updateReviewPhotoCards(...a),
}));
vi.mock('@/shared/lib/id-token', () => ({ getIdTokenOrThrow: async () => 'token' }));
vi.mock('../model/compress', () => ({ compressPhoto: (f: File) => compressPhoto(f) }));
vi.mock('@/shared/lib/firebase', () => ({
  getClientAuth: () => ({ currentUser: { email: 'a@example.com' } }),
}));

import { ReviewPhotoGrid } from './review-photo-grid';

beforeAll(() => {
  // jsdom에는 Radix Select가 쓰는 scrollIntoView·포인터 캡처가 없다.
  Element.prototype.scrollIntoView = () => undefined;
  Element.prototype.hasPointerCapture = () => false;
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

const renderGrid = (hasAlbum = true, cardSizes: number[] = []) => {
  // 행사 상세는 같은 키(`['events', id]`)로 행사를 구독한다. 묶음을 바꾸면 이 캐시를 바로 고친다.
  const client = new QueryClient();
  const event = makeEvent(
    {},
    { review: { albumUrl: '', sheetUrl: '', photoCardSizes: cardSizes } },
  );
  client.setQueryData(['events', 'e1'], event);
  return render(
    <QueryClientProvider client={client}>
      <ReviewPhotoGrid eventId="e1" hasAlbum={hasAlbum} cardSizes={cardSizes} />
    </QueryClientProvider>,
  );
};
// 맨 위 알림 영역. 고른 사진이 있으면 「사진 카드」 목록 옆에도 알림 영역이 있다.
const topAlert = () => screen.getAllByRole('alert')[0];
const selectedN = (n: number, total = n) =>
  Array.from({ length: total }, (_, i) =>
    makeReviewPhoto({ id: `p${i}`, selectedOrder: i < n ? i + 1 : null }),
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

test('사진 카드가 8장을 넘게 고르면 고르지 않고 묶음을 늘리라고 알린다', async () => {
  const user = userEvent.setup();
  photos = selectedN(8, 9);
  renderGrid();
  await user.click(await screen.findByRole('button', { name: '사진 9' }));
  expect(updateSelection).not.toHaveBeenCalled();
  expect(topAlert()).toHaveTextContent(
    '사진 카드는 8장까지입니다. 묶음을 늘리거나 사진을 빼 주세요.',
  );
});

test('묶음이 있으면 사진 카드 8장 안에서 20장까지 고르고, 그 뒤는 막는다', async () => {
  const user = userEvent.setup();
  photos = selectedN(8, 9);
  renderGrid(true, [2]);
  expect(
    screen.getByText('누른 순서대로 캐러셀에 들어갑니다. 사진은 20장, 사진 카드는 8장까지입니다.'),
  ).toBeInTheDocument();
  // 카드 [2] + 한 장씩 6장 = 7장이므로 9번째 사진을 더해도 카드는 8장이다.
  await user.click(await screen.findByRole('button', { name: '사진 9' }));
  expect(updateSelection).toHaveBeenLastCalledWith('e1', [{ id: 'p8', selectedOrder: 9 }]);
  updateSelection.mockClear();
  cleanup();
  photos = selectedN(20, 21);
  renderGrid(true, [4, 4, 4, 4, 4]);
  await user.click(await screen.findByRole('button', { name: '사진 21' }));
  expect(updateSelection).not.toHaveBeenCalled();
  expect(topAlert()).toHaveTextContent('사진은 20장까지 고를 수 있습니다.');
});

test('고른 사진을 묶음대로 사진 카드로 나눠 보인다', async () => {
  photos = selectedN(3, 4);
  renderGrid(true, [2]);
  const cards = await screen.findByRole('list', { name: '사진 카드' });
  const items = within(cards).getAllByRole('listitem');
  expect(items).toHaveLength(2);
  expect(within(items[0]).getByText('카드 1')).toBeInTheDocument();
  expect(items[0].querySelectorAll('img')).toHaveLength(2);
  expect(within(items[0]).getByRole('combobox', { name: '카드 1 사진 2장' })).toBeInTheDocument();
  expect(items[1].querySelectorAll('img')).toHaveLength(1);
  expect(within(items[1]).getByRole('combobox', { name: '카드 2 사진 1장' })).toBeInTheDocument();
});

test('고른 사진이 없으면 사진 카드 목록을 보이지 않는다', async () => {
  photos = selectedN(0, 2);
  renderGrid();
  await screen.findByText('고른 사진 0장 / 올린 사진 2장');
  expect(screen.queryByRole('list', { name: '사진 카드' })).toBeNull();
});

test('카드의 장수를 고르면 그 카드 위치까지 채워 묶음을 저장한다', async () => {
  const user = userEvent.setup();
  photos = selectedN(3);
  renderGrid();
  await user.click(await screen.findByRole('combobox', { name: '카드 2 사진 1장' }));
  expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['1장', '2장', '4장']);
  await user.click(screen.getByRole('option', { name: '2장' }));
  expect(updateReviewPhotoCards).toHaveBeenLastCalledWith('e1', [1, 2]);
  // 구독 응답 전에 다른 카드를 바꿔도 앞의 변경 위에 계산한다.
  await user.click(screen.getByRole('combobox', { name: '카드 1 사진 1장' }));
  await user.click(screen.getByRole('option', { name: '4장' }));
  expect(updateReviewPhotoCards).toHaveBeenLastCalledWith('e1', [4, 2]);
});

test('키보드로 카드의 장수를 고른다', async () => {
  const user = userEvent.setup();
  photos = selectedN(2);
  renderGrid();
  const trigger = await screen.findByRole('combobox', { name: '카드 1 사진 1장' });
  trigger.focus();
  await user.keyboard('{Enter}');
  await user.keyboard('{ArrowDown}{Enter}');
  expect(updateReviewPhotoCards).toHaveBeenLastCalledWith('e1', [2]);
});

test('묶음을 바꿔 사진 카드가 8장을 넘으면 저장하지 않고 알린다', async () => {
  const user = userEvent.setup();
  photos = selectedN(9);
  renderGrid(true, [2]);
  await user.click(await screen.findByRole('combobox', { name: '카드 1 사진 2장' }));
  await user.click(screen.getByRole('option', { name: '1장' }));
  expect(updateReviewPhotoCards).not.toHaveBeenCalled();
  // 좁은 화면에서 위쪽 알림이나 8장 목록의 끝은 몇 화면 떨어져 있으므로 오류는 바꾼 카드 아래에 보인다.
  const card = within(screen.getByRole('list', { name: '사진 카드' })).getAllByRole('listitem')[0];
  expect(within(card).getByRole('alert')).toHaveTextContent(
    '사진 카드는 8장까지입니다. 묶음을 늘리거나 사진을 빼 주세요.',
  );
  expect(screen.getAllByRole('alert')[0]).toBeEmptyDOMElement();
});

const LIMIT = '사진 카드는 8장까지입니다. 묶음을 늘리거나 사진을 빼 주세요.';
const chooseSize = async (user: ReturnType<typeof userEvent.setup>, from: string, to: string) => {
  await user.click(await screen.findByRole('combobox', { name: from }));
  await user.click(screen.getByRole('option', { name: to }));
};

test('같은 묶음 변경을 다시 거부하면 알림을 새로 그려 다시 읽힌다', async () => {
  const user = userEvent.setup();
  photos = selectedN(9);
  renderGrid(true, [2]);
  await chooseSize(user, '카드 1 사진 2장', '1장');
  const first = screen.getByText(LIMIT);
  await chooseSize(user, '카드 1 사진 2장', '1장');
  expect(screen.getByText(LIMIT)).not.toBe(first);
});

test('사진을 고르거나 풀면 카드 아래 묶음 오류를 지운다', async () => {
  const user = userEvent.setup();
  photos = selectedN(9);
  renderGrid(true, [2]);
  await chooseSize(user, '카드 1 사진 2장', '1장');
  expect(screen.getByText(LIMIT)).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '사진 9, 9번째로 고름' }));
  expect(screen.queryByText(LIMIT)).toBeNull();
});

test('묶음 저장에 성공하면 맨 위 고르기 오류를 지운다', async () => {
  const user = userEvent.setup();
  photos = selectedN(8, 9);
  renderGrid();
  await user.click(await screen.findByRole('button', { name: '사진 9' }));
  expect(topAlert()).toHaveTextContent(LIMIT);
  await chooseSize(user, '카드 1 사진 1장', '2장');
  expect(updateReviewPhotoCards).toHaveBeenLastCalledWith('e1', [2]);
  expect(topAlert()).toBeEmptyDOMElement();
});

test('「사진 카드」 목록의 이름은 한 번만 읽힌다', async () => {
  photos = selectedN(2);
  renderGrid();
  expect(await screen.findByRole('list', { name: '사진 카드' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: '사진 카드' })).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: '사진 카드' })).toBeNull();
});

test('사진 카드 미리보기는 실제 카드처럼 2장은 위아래, 3장은 위 하나·아래 둘, 4장은 2×2로 놓는다', async () => {
  photos = selectedN(9);
  renderGrid(true, [2, 4, 4]);
  const items = within(await screen.findByRole('list', { name: '사진 카드' })).getAllByRole(
    'listitem',
  );
  const cells = (i: number) => [...items[i].querySelectorAll('[data-photo-cell]')];
  // [p0,p1] 위아래, [p2..p5] 2×2, [p6..p8] 위 하나·아래 둘
  expect(cells(0).map((c) => c.className.includes('col-span-2'))).toEqual([true, true]);
  expect(cells(1).map((c) => c.className.includes('col-span-2'))).toEqual([
    false,
    false,
    false,
    false,
  ]);
  expect(cells(2).map((c) => c.className.includes('col-span-2'))).toEqual([true, false, false]);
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
  await waitFor(() => expect(topAlert()).toHaveTextContent('사진을 줄이지 못했습니다: big.jpg'));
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
  expect(topAlert()).toHaveTextContent('한 행사에 사진은 30장까지 올릴 수 있습니다.');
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
