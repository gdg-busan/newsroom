import { cleanup, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

const mounts = vi.hoisted(() => ({ count: 0 }));
vi.mock('@/widgets/event-detail', async () => {
  const { useEffect } = await import('react');
  return {
    EventDetail: ({ id }: { id: string }) => {
      useEffect(() => {
        mounts.count += 1;
      }, []);
      return <p>{id}</p>;
    },
  };
});

vi.mock('@/widgets/survey-dashboard', () => ({ EventSurveyDashboard: () => null }));

import { EventDetailPage } from './event-detail-page';

afterEach(cleanup);

test('다른 행사로 바뀌면 상세를 새로 시작해 이전 행사의 입력이 넘어가지 않는다', () => {
  const { rerender } = render(<EventDetailPage id="a" />);
  rerender(<EventDetailPage id="b" />);
  expect(mounts.count).toBe(2);
});
