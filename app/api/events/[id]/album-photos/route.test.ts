import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  verifyOperator: vi.fn(),
  event: vi.fn<(path: string) => Record<string, unknown> | null>(),
}));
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
    doc: (path: string) => ({
      get: async () => {
        const data = mocks.event(path);
        return {
          exists: data !== null,
          get: (field: string) =>
            field.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)?.[k], data),
        };
      },
    }),
  }),
}));

import { OperatorError } from '@/features/auth/api/verify-operator.server';
import { GET } from './route';

const html = readFileSync(
  join(process.cwd(), 'src/features/upload-review-photos/model/__fixtures__/shared-album.html'),
  'utf8',
);
const SHARE = 'https://photos.google.com/share/FAKE-ALBUM?key=FAKE-KEY';
const p = { params: Promise.resolve({ id: 'e1' }) };
const req = () => new Request('http://x.test/api/events/e1/album-photos');
const fetchMock = vi.fn<typeof fetch>();
const logs = () =>
  JSON.stringify(
    [console.error, console.warn, console.info, console.log].flatMap(
      (fn) => vi.mocked(fn).mock.calls,
    ),
  );

beforeEach(() => {
  vi.resetAllMocks();
  mocks.verifyOperator.mockResolvedValue({ email: 'a@gdg.dev' });
  mocks.event.mockReturnValue({ review: { albumUrl: ` ${SHARE} ` } });
  vi.stubGlobal('fetch', fetchMock);
  for (const k of ['error', 'warn', 'info', 'log'] as const)
    vi.spyOn(console, k).mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('운영진이 아니면 401/403이고 앨범을 읽지 않는다', async () => {
  for (const status of [401, 403] as const) {
    mocks.verifyOperator.mockRejectedValueOnce(new OperatorError(status, 'x'));
    expect((await GET(req(), p)).status).toBe(status);
  }
  expect(fetchMock).not.toHaveBeenCalled();
});

test('저장된 앨범 링크로 사진 id와 미리보기·크게 보기 주소를 돌려준다', async () => {
  fetchMock.mockResolvedValue(new Response(html));
  const res = await GET(req(), p);
  expect(res.status).toBe(200);
  expect(await res.json()).toEqual({
    photos: [1, 2, 3].map((n) => ({
      id: `fake-photo-${n}`,
      thumbUrl: `https://lh3.googleusercontent.com/pw/FAKE${n}=w300-h375-c`,
      viewUrl: `https://lh3.googleusercontent.com/pw/FAKE${n}=w1080-h1350-c`,
    })),
    hasMore: false,
  });
  expect(mocks.event).toHaveBeenCalledWith('events/e1');
  expect(fetchMock.mock.calls[0][0]).toBe(SHARE);
});

test('앨범 링크가 없거나 앨범 링크가 아니면 400이다', async () => {
  for (const review of [{ albumUrl: '' }, {}, undefined]) {
    mocks.event.mockReturnValueOnce({ review });
    const res = await GET(req(), p);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: '행사에 구글 포토 앨범 링크가 없습니다' });
  }
  mocks.event.mockReturnValueOnce({ review: { albumUrl: 'https://example.com/share/x' } });
  expect((await GET(req(), p)).status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
});

test('행사가 없으면 404다', async () => {
  mocks.event.mockReturnValueOnce(null);
  expect((await GET(req(), p)).status).toBe(404);
});

test('파싱 실패는 502 album_unreadable이고 오류 이름만 로그에 남긴다', async () => {
  fetchMock.mockResolvedValue(new Response('<html></html>'));
  const res = await GET(req(), p);
  expect(res.status).toBe(502);
  expect(await res.json()).toEqual({ error: 'album_unreadable' });
  expect(logs()).toContain('AlbumParseError');
  expect(logs()).toContain('e1');
});

test('그 밖의 외부 실패는 502이고 링크·주소를 로그에 남기지 않는다', async () => {
  fetchMock.mockRejectedValueOnce(
    new TypeError('fetch failed', { cause: new Error(`connect ${SHARE}`) }),
  );
  const res = await GET(req(), p);
  expect(res.status).toBe(502);
  expect((await res.json()).error).not.toBe('album_unreadable');
  fetchMock.mockResolvedValueOnce(new Response('', { status: 500 }));
  expect((await GET(req(), p)).status).toBe(502);
  expect(logs()).toContain('TypeError');
  expect(logs()).not.toMatch(/FAKE|photos\.|googleusercontent|key=/);
});

test('사진 모양이 아닌 항목은 장수만 로그에 남긴다', async () => {
  fetchMock.mockResolvedValue(
    new Response(html.replace('[["fake-photo-1"', '[["fake-video-1",null],["fake-photo-1"')),
  );
  const res = await GET(req(), p);
  expect((await res.json()).photos).toHaveLength(3);
  expect(logs()).not.toMatch(/FAKE|fake-video|googleusercontent/);
  expect(vi.mocked(console.warn).mock.calls[0]).toContain(1);
});
