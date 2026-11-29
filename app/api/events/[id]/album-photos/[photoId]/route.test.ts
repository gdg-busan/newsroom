import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ verifyOperator: vi.fn(), albumUrl: '' }));
vi.mock('@/features/auth/api/verify-operator.server', async () => {
  class OperatorError extends Error {
    constructor(
      readonly status: 401 | 403,
      message: string,
    ) {
      super(message);
    }
  }
  return { OperatorError, verifyOperator: mocks.verifyOperator };
});
vi.mock('@/shared/lib/firebase/admin.server', () => ({
  adminDb: () => ({
    doc: () => ({
      get: async () => ({
        exists: true,
        get: () => mocks.albumUrl,
      }),
    }),
  }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { GET } from './route';

const html = readFileSync(
  join(process.cwd(), 'src/features/upload-review-photos/model/__fixtures__/shared-album.html'),
  'utf8',
);
const ctx = (photoId: string) => ({ params: Promise.resolve({ id: 'e1', photoId }) });
const req = () => new Request('http://x.test/api/events/e1/album-photos/p');
const fetchMock = vi.fn<typeof fetch>();
const photo = (body: BodyInit, type = 'image/jpeg') =>
  new Response(body, { headers: { 'Content-Type': type } });
const logs = () =>
  JSON.stringify([console.error, console.warn].flatMap((fn) => vi.mocked(fn).mock.calls));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.albumUrl = 'https://photos.google.com/share/FAKE-ALBUM?key=FAKE-KEY';
  vi.stubGlobal('fetch', fetchMock);
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test('운영진이 아니면 401/403이고 아무것도 받지 않는다', async () => {
  for (const status of [401, 403] as const) {
    mocks.verifyOperator.mockRejectedValueOnce(new OperatorError(status, 'x'));
    expect((await GET(req(), ctx('fake-photo-1'))).status).toBe(status);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test('앨범을 다시 읽어 그 id의 1080×1350 JPEG를 돌려준다', async () => {
  fetchMock
    .mockResolvedValueOnce(new Response(html))
    .mockResolvedValueOnce(photo(new Uint8Array([0xff, 0xd8, 0xff])));
  const res = await GET(req(), ctx('fake-photo-2'));
  expect(res.status).toBe(200);
  expect(res.headers.get('Content-Type')).toBe('image/jpeg');
  expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([0xff, 0xd8, 0xff]);
  expect(fetchMock.mock.calls[1][0]).toBe(
    'https://lh3.googleusercontent.com/pw/FAKE2=w1080-h1350-c',
  );
});

test('앨범에 없는 id는 404이고 사진을 요청하지 않는다', async () => {
  fetchMock.mockResolvedValueOnce(new Response(html));
  const res = await GET(req(), ctx('https://evil.example/x'));
  expect(res.status).toBe(404);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('사진 주소가 사진 호스트가 아니면 요청하지 않고 502다', async () => {
  fetchMock.mockResolvedValueOnce(
    new Response(
      html.replace('https://lh3.googleusercontent.com/pw/FAKE1', 'https://evil.example/pw/FAKE1'),
    ),
  );
  expect((await GET(req(), ctx('fake-photo-1'))).status).toBe(502);
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('에뮬레이터 실행에서는 테스트 origin의 사진만 받는다', async () => {
  const origin = 'http://127.0.0.1:4999';
  vi.stubEnv('NEXT_PUBLIC_USE_EMULATORS', '1');
  vi.stubEnv('GOOGLE_PHOTOS_TEST_ORIGIN', origin);
  mocks.albumUrl = `${origin}/share/FAKE-ALBUM`;
  const fake = html.replaceAll('https://lh3.googleusercontent.com', origin);
  fetchMock.mockResolvedValueOnce(new Response(fake)).mockResolvedValueOnce(photo('x'));
  expect((await GET(req(), ctx('fake-photo-1'))).status).toBe(200);
  expect(fetchMock.mock.calls[1][0]).toBe(`${origin}/pw/FAKE1=w1080-h1350-c`);
  // 테스트 origin을 쓰는 동안에는 실제 사진 호스트도 받지 않는다.
  fetchMock.mockResolvedValueOnce(new Response(html));
  expect((await GET(req(), ctx('fake-photo-1'))).status).toBe(502);
  expect(fetchMock).toHaveBeenCalledTimes(3);
});

test('JPEG가 아니면 415 not_photo다', async () => {
  for (const type of ['image/png', 'video/mp4']) {
    fetchMock.mockResolvedValueOnce(new Response(html)).mockResolvedValueOnce(photo('x', type));
    const res = await GET(req(), ctx('fake-photo-1'));
    expect(res.status).toBe(415);
    expect(await res.json()).toEqual({ error: 'not_photo' });
  }
});

test('2MB를 넘거나 외부 실패면 502이고 주소를 로그에 남기지 않는다', async () => {
  fetchMock
    .mockResolvedValueOnce(new Response(html))
    .mockResolvedValueOnce(photo(new Uint8Array(2 * 1024 * 1024 + 1)));
  expect((await GET(req(), ctx('fake-photo-1'))).status).toBe(502);
  fetchMock.mockResolvedValueOnce(new Response(html)).mockRejectedValueOnce(
    new TypeError('fetch failed', {
      cause: new Error('connect lh3.googleusercontent.com/pw/FAKE1'),
    }),
  );
  expect((await GET(req(), ctx('fake-photo-1'))).status).toBe(502);
  expect(logs()).toContain('TypeError');
  expect(logs()).toContain('e1');
  expect(logs()).not.toMatch(/FAKE|photos\.|googleusercontent|key=/);
});
