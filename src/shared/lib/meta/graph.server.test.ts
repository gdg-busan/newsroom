import { expect, test, vi } from 'vitest';
import { graphRequest } from './graph.server';
import { createInstagramClient } from './instagram.server';

/** 신호가 중단될 때까지 응답하지 않는 fetch. */
const hanging = (seen: AbortSignal[] = []) =>
  vi.fn((_url: unknown, init?: RequestInit) => {
    const signal = init?.signal;
    if (signal) seen.push(signal);
    return new Promise<Response>((_, reject) => {
      if (signal?.aborted) return reject(signal.reason);
      signal?.addEventListener('abort', () => reject(signal.reason));
    });
  }) as unknown as typeof globalThis.fetch;

test('Graph 요청은 30초 제한 시간을 신호로 넘긴다', async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  const pending = graphRequest(hanging(), 'GET', 'https://graph.example/v1', {});
  expect(timeout).toHaveBeenCalledWith(30_000);
  controller.abort(new DOMException('timeout', 'TimeoutError'));
  await expect(pending).rejects.toMatchObject({ name: 'TimeoutError' });
  timeout.mockRestore();
});

test('응답이 없어 제한 시간이 지나면 그 채널만 실패로 남는다', async () => {
  const controller = new AbortController();
  const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(controller.signal);
  const ig = createInstagramClient({
    userId: 'ig1',
    token: 't',
    fetch: hanging(),
    sleep: async () => {},
    log: () => {},
  });
  const pending = ig.publishCarousel({
    imageUrls: ['https://a/1', 'https://a/2'],
    alts: ['일', '이'],
    caption: '캡션',
    existing: null,
  });
  controller.abort(new DOMException('timeout', 'TimeoutError'));
  await expect(pending).resolves.toMatchObject({
    state: 'failed',
    error: 'Meta에 연결하지 못했습니다. 잠시 후 다시 시도하세요.',
  });
  timeout.mockRestore();
});
