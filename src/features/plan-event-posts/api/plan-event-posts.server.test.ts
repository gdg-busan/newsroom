import { expect, test, vi } from 'vitest';
import { initialSchedule, makeEvent } from '@/entities/event';
import { DEFAULT_AUTO_SCHEDULE } from '@/entities/settings';
import { planEventPosts } from './plan-event-posts.server';

const ok = { confirmed: true };
const event = makeEvent(
  {
    name: { value: '빌더 데이', ...ok },
    date: { value: '2027-01-30', ...ok },
    signupUrl: { value: 'https://example.com/a', ...ok },
  },
  { schedule: initialSchedule(DEFAULT_AUTO_SCHEDULE, true) },
);

const deps = (events = [event], existing: string[] = []) => ({
  listEvents: async () => events,
  autoSchedule: DEFAULT_AUTO_SCHEDULE,
  existingPostIds: async () => new Set(existing),
  request: vi.fn(async () => 'requested' as const),
});

test('행사 10일 전에는 3일 안에 오는 카운트다운만 요청하고 지난 광고는 요청하지 않는다', async () => {
  const d = deps();
  const out = await planEventPosts(d, '2027-01-20');
  expect(out.requested).toEqual(['e1__countdown_d7']);
  expect(d.request).toHaveBeenCalledWith({
    eventId: 'e1',
    stage: 'countdown',
    day: 7,
    scheduledAt: '2027-01-23T10:00:00+09:00',
  });
});

test('장소가 확정되지 않았으면 전날 안내를 요청하지 않고 이유를 남긴다', async () => {
  const out = await planEventPosts(deps(), '2027-01-27');
  expect(out.requested).not.toContain('e1__dayBefore');
  expect(out.skipped.e1__dayBefore).toBe('needsConfirm');
});

test('이미 글이 있는 단계는 요청하지 않는다', async () => {
  const out = await planEventPosts(deps([event], ['e1__countdown_d7']), '2027-01-20');
  expect(out.requested).toEqual([]);
  expect(out.skipped.e1__countdown_d7).toBe('exists');
});

test('일정이 없는 기존 행사는 아무것도 요청하지 않는다', async () => {
  const { schedule: _, ...legacy } = event;
  const d = deps([legacy]);
  expect((await planEventPosts(d, '2027-01-20')).requested).toEqual([]);
  expect(d.request).not.toHaveBeenCalled();
});

test('요청 사이에 다른 쪽이 먼저 만들었으면 건너뛴 것으로 남긴다', async () => {
  const d = { ...deps(), request: vi.fn(async () => 'exists' as const) };
  const out = await planEventPosts(d, '2027-01-20');
  expect(out).toEqual({ requested: [], skipped: { e1__countdown_d7: 'exists' } });
});

test('앨범 링크가 있는데 고른 사진이 없으면 후기를 요청하지 않고 사진을 기다린다', async () => {
  const withAlbum = {
    ...event,
    retro: '회고',
    review: { albumUrl: 'https://photos.example.com/a', sheetUrl: '', photoCardSizes: [] },
  };
  const waiting = { ...deps([withAlbum]), listPhotos: async () => [{ selectedOrder: null }] };
  const out = await planEventPosts(waiting, '2027-01-30');
  expect(out.requested).not.toContain('e1__review');
  expect(out.skipped.e1__review).toBe('needsConfirm');

  const ready = { ...deps([withAlbum]), listPhotos: async () => [{ selectedOrder: 1 }] };
  expect((await planEventPosts(ready, '2027-01-30')).requested).toContain('e1__review');
});
