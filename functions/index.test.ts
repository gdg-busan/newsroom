// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';
import { runPublish } from '@/features/publish-post/api/run-publish.server';
import { publishDue } from './index';

vi.mock('@/features/publish-post/api/run-publish.server', () => ({
  defaultPublishDeps: vi.fn(() => ({})),
  runPublish: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test('5분마다 실행하며 늦어진 회차는 실제 시작 시각까지 밀린 예약을 확인한다', async () => {
  expect(publishDue.__endpoint.scheduleTrigger).toMatchObject({
    schedule: '*/5 * * * *',
    timeZone: 'Asia/Seoul',
  });
  const now = new Date('2026-12-16T06:04:00Z');
  vi.useFakeTimers();
  vi.setSystemTime(now);
  vi.mocked(runPublish).mockResolvedValue({ failed: 0, published: 1 });
  await publishDue.run({ scheduleTime: '2026-12-16T05:55:00Z' });
  expect(runPublish).toHaveBeenCalledWith({}, now);
});

test('게시 실패가 있으면 예약 실행을 실패로 기록한다', async () => {
  vi.mocked(runPublish).mockResolvedValue({ failed: 1, published: 0 });
  await expect(publishDue.run({ scheduleTime: '2026-12-16T05:55:00Z' })).rejects.toThrow();
});

test('내부 예외의 본문은 함수 오류에 노출하지 않는다', async () => {
  vi.mocked(runPublish).mockRejectedValue(new Error('가상 민감 정보'));
  await expect(publishDue.run({ scheduleTime: '2026-12-16T05:55:00Z' })).rejects.toThrow(
    /^게시 작업 실패 \(Error\)$/,
  );
});
