import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

vi.mock('@/shared/lib/id-token', () => ({ getIdTokenOrThrow: async () => 'token' }));

import { AlbumPicker } from './album-picker';

const list = (n: number, hasMore = false) =>
  Response.json({
    photos: Array.from({ length: n }, (_, i) => ({
      id: `a${i + 1}`,
      thumbUrl: `https://example.test/t${i + 1}`,
      viewUrl: `https://example.test/v${i + 1}`,
    })),
    hasMore,
  });
const jpeg = () =>
  new Response(new Uint8Array([0xff, 0xd8, 0xff]), { headers: { 'Content-Type': 'image/jpeg' } });

const fetchMock = vi.fn<typeof fetch>();
const onImport = vi.fn<(files: File[]) => Promise<void>>();
const onImportingChange = vi.fn<(importing: boolean) => void>();

beforeEach(() => {
  vi.clearAllMocks();
  onImport.mockResolvedValue();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderPicker = (props: { hasAlbum?: boolean; room?: number } = {}) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AlbumPicker
        eventId="e1"
        hasAlbum={props.hasAlbum ?? true}
        room={props.room ?? 30}
        onImport={onImport}
        onImportingChange={onImportingChange}
      />
    </QueryClientProvider>,
  );

const open = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: '앨범에서 고르기' }));
  return screen.findByRole('dialog', { name: '앨범에서 고르기' });
};

test('앨범 링크가 없으면 막히고 도움말을 보인다', async () => {
  const user = userEvent.setup();
  renderPicker({ hasAlbum: false });
  const button = screen.getByRole('button', { name: '앨범에서 고르기' });
  expect(button).toHaveAttribute('aria-disabled', 'true');
  expect(button).toHaveAccessibleDescription('「구글 포토 앨범 링크」를 저장하면 쓸 수 있습니다.');
  await user.click(button);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('열면 토큰을 붙여 앨범 목록을 읽고 사진 칸을 보인다', async () => {
  const user = userEvent.setup();
  let release: (r: Response) => void = () => {};
  fetchMock.mockReturnValueOnce(new Promise((r) => (release = r)));
  renderPicker({ room: 5 });
  const dialog = await open(user);
  expect(dialog).toHaveAccessibleDescription('행사 앨범의 사진입니다. 5장까지 고를 수 있습니다.');
  expect(await screen.findByText('앨범을 불러오는 중입니다')).toBeInTheDocument();
  release(list(3));
  expect(await screen.findByRole('button', { name: '사진 3' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
  expect(fetchMock).toHaveBeenCalledWith('/api/events/e1/album-photos', {
    headers: { authorization: 'Bearer token' },
  });
  expect(screen.getByRole('button', { name: '가져오기' })).toHaveAttribute('aria-disabled', 'true');
  expect(screen.queryByText(/처음 .장만 보입니다/)).not.toBeInTheDocument();
});

test('남은 자리를 채우면 나머지 사진은 고를 수 없다', async () => {
  const user = userEvent.setup();
  fetchMock.mockResolvedValueOnce(list(3));
  renderPicker({ room: 2 });
  await open(user);
  await user.click(await screen.findByRole('button', { name: '사진 1' }));
  await user.click(screen.getByRole('button', { name: '사진 2' }));
  const third = screen.getByRole('button', { name: '사진 3' });
  expect(third).toBeDisabled();
  await user.click(third);
  expect(third).toHaveAttribute('aria-pressed', 'false');
  // 고른 사진을 다시 누르면 풀리고 자리가 난다.
  await user.click(screen.getByRole('button', { name: '사진 1' }));
  expect(third).toBeEnabled();
});

test('가져오기는 고른 id마다 사진을 받아 JPEG 파일로 넘기고, 사진이 아닌 것은 건너뛴다', async () => {
  const user = userEvent.setup();
  fetchMock
    .mockResolvedValueOnce(list(3))
    .mockResolvedValueOnce(jpeg())
    .mockResolvedValueOnce(Response.json({ error: 'not_photo' }, { status: 415 }))
    .mockResolvedValueOnce(jpeg());
  renderPicker();
  await open(user);
  for (const name of ['사진 1', '사진 2', '사진 3'])
    await user.click(await screen.findByRole('button', { name }));
  await user.click(screen.getByRole('button', { name: '가져오기' }));

  await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
  expect(fetchMock.mock.calls.slice(1).map((c) => c[0])).toEqual([
    '/api/events/e1/album-photos/a1',
    '/api/events/e1/album-photos/a2',
    '/api/events/e1/album-photos/a3',
  ]);
  expect(fetchMock.mock.calls[1][1]).toEqual({ headers: { authorization: 'Bearer token' } });
  const files = onImport.mock.calls[0][0];
  expect(files).toHaveLength(2);
  for (const f of files) {
    expect(f).toBeInstanceOf(File);
    expect(f.type).toBe('image/jpeg');
  }
  expect(files.map((f) => f.name)).toEqual(['a1.jpg', 'a3.jpg']);
  // 가져오기 전체(받기·저장) 동안 그리드에 알린다.
  expect(onImportingChange.mock.calls).toEqual([[true], [false]]);
  expect(onImportingChange.mock.invocationCallOrder[0]).toBeLessThan(
    fetchMock.mock.invocationCallOrder[1],
  );
  expect(onImportingChange.mock.invocationCallOrder[1]).toBeGreaterThan(
    onImport.mock.invocationCallOrder[0],
  );
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByText('1장은 사진이 아니어서 건너뛰었습니다.')).toBeInTheDocument();
});

test('가져오는 동안 몇 번째 사진인지 보인다', async () => {
  const user = userEvent.setup();
  let release: (r: Response) => void = () => {};
  fetchMock
    .mockResolvedValueOnce(list(2))
    .mockResolvedValueOnce(jpeg())
    .mockReturnValueOnce(new Promise((r) => (release = r)));
  renderPicker();
  await open(user);
  await user.click(await screen.findByRole('button', { name: '사진 1' }));
  await user.click(screen.getByRole('button', { name: '사진 2' }));
  await user.click(screen.getByRole('button', { name: '가져오기' }));
  expect(await screen.findByText('2/2장 가져오는 중')).toBeInTheDocument();
  release(jpeg());
  await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
});

test('앨범을 읽지 못하면 이유와 「사진 올리기」를 안내한다', async () => {
  const user = userEvent.setup();
  fetchMock.mockResolvedValueOnce(Response.json({ error: 'album_unreadable' }, { status: 502 }));
  renderPicker();
  await open(user);
  expect(
    await screen.findByText(
      '앨범을 읽지 못했습니다. 앨범이 링크 공유로 열려 있는지 확인하고, 안 되면 「사진 올리기」를 써 주세요.',
    ),
  ).toBeInTheDocument();
});

test('앨범이 더 있으면 처음 몇 장만 보인다고 안내하고, 비었으면 빈 앨범이라고 한다', async () => {
  const user = userEvent.setup();
  fetchMock.mockResolvedValueOnce(list(3, true));
  renderPicker();
  await open(user);
  expect(
    await screen.findByText('앨범의 처음 3장만 보입니다. 나머지는 「사진 올리기」를 써 주세요.'),
  ).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: '취소' }));

  fetchMock.mockResolvedValueOnce(list(0));
  await open(user);
  expect(await screen.findByText('앨범에 사진이 없습니다.')).toBeInTheDocument();
});

test('사진을 받지 못하면(404·502·연결 실패) 장수를 알리고, 다시 열면 알림을 지운다', async () => {
  const user = userEvent.setup();
  fetchMock
    .mockResolvedValueOnce(list(3))
    .mockResolvedValueOnce(Response.json({ error: '앨범에 없는 사진입니다' }, { status: 404 }))
    .mockResolvedValueOnce(Response.json({ error: '사진을 받지 못했습니다' }, { status: 502 }))
    .mockRejectedValueOnce(new TypeError('Failed to fetch'));
  renderPicker();
  await open(user);
  for (const name of ['사진 1', '사진 2', '사진 3'])
    await user.click(await screen.findByRole('button', { name }));
  await user.click(screen.getByRole('button', { name: '가져오기' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(onImport).not.toHaveBeenCalled();
  expect(screen.getByRole('status')).toHaveTextContent(
    '3장은 받지 못했습니다. 다시 시도해 주세요.',
  );
  expect(onImportingChange.mock.calls).toEqual([[true], [false]]);

  fetchMock.mockResolvedValueOnce(list(1));
  await open(user);
  expect(screen.getByText('', { selector: 'p[role="status"].order-last' })).toBeEmptyDOMElement();
});

test('가져오는 중에 대화상자를 닫으면 끝날 때까지 다시 열 수 없다', async () => {
  const user = userEvent.setup();
  let release: (r: Response) => void = () => {};
  fetchMock.mockResolvedValueOnce(list(1)).mockReturnValueOnce(new Promise((r) => (release = r)));
  renderPicker();
  await open(user);
  await user.click(await screen.findByRole('button', { name: '사진 1' }));
  await user.click(screen.getByRole('button', { name: '가져오기' }));
  await user.click(screen.getByRole('button', { name: '취소' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const trigger = screen.getByRole('button', { name: '앨범에서 고르기' });
  expect(trigger).toHaveAttribute('aria-disabled', 'true');
  await user.click(trigger);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

  release(jpeg());
  await waitFor(() => expect(onImport).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(trigger).not.toHaveAttribute('aria-disabled'));
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('크게 보기에서 앨범의 큰 사진을 보고 넘기며 고르면 칸과 배지 번호에 반영된다', async () => {
  const user = userEvent.setup();
  fetchMock.mockResolvedValueOnce(list(3));
  renderPicker({ room: 2 });
  await open(user);
  await user.click(await screen.findByRole('button', { name: '사진 3' }));
  await user.click(screen.getByRole('button', { name: '사진 2 크게 보기' }));
  const viewer = await screen.findByRole('dialog', { name: '사진 2' });
  expect(viewer.querySelector('img')).toHaveAttribute('src', 'https://example.test/v2');
  await user.click(within(viewer).getByRole('button', { name: '고르기' }));
  expect(within(viewer).getByRole('button', { name: '고르기 풀기' })).toBeInTheDocument();
  await user.click(within(viewer).getByRole('button', { name: '이전' }));
  // 두 장을 다 골라 첫 사진은 더 고를 수 없다.
  expect(await screen.findByRole('dialog', { name: '사진 1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '고르기' })).toHaveAttribute('aria-disabled', 'true');
  await user.keyboard('{Escape}');
  const picker = await screen.findByRole('dialog', { name: '앨범에서 고르기' });
  expect(within(picker).getByRole('button', { name: '사진 2' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // 배지 번호는 누른 순서다.
  const badge = (n: string) =>
    within(picker)
      .getByRole('button', { name: `사진 ${n}` })
      .parentElement?.querySelector('span[aria-hidden="true"]')?.textContent;
  expect([badge('1'), badge('2'), badge('3')]).toEqual([undefined, '2', '1']);
});
