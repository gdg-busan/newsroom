import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { makeEvent } from '@/entities/event';
import { makeSurvey } from '@/entities/survey';

const saveEvent = vi.fn();
const themes = {
  good: [{ keyword: '발표', summary: '발표가 좋았다', count: 3 }],
  improve: [],
  topics: [],
  insights: [],
};
vi.mock('@/shared/lib/query', () => ({
  useFirestoreQuery: (key: unknown[]) => ({
    isPending: false,
    isError: false,
    data: key[0] === 'meetings' ? [] : key[0] === 'surveys' ? makeSurvey({ themes }) : makeEvent(),
  }),
}));
vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({ isPending: false, isError: false, data: undefined }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/shared/lib/google', () => ({
  useGoogleConnection: () => ({ data: { connected: true, canReadSheets: true } }),
}));
vi.mock('@/features/edit-event', async (orig) => ({
  ...(await orig<typeof import('@/features/edit-event')>()),
  saveEvent: (...a: unknown[]) => saveEvent(...a),
}));
vi.mock('@/features/generate-post', () => ({ useRequestGeneration: () => ({}) }));
vi.mock('@/features/link-ticketa', () => ({ TicketaPanel: () => null }));
vi.mock('@/features/plan-event-posts', () => ({
  ReviewPostAction: () => null,
  ScheduleTable: () => null,
}));
vi.mock('@/features/upload-review-photos', () => ({ ReviewPhotoGrid: () => null }));

import { EventDetail } from './event-detail';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});
afterEach(cleanup);

test('「만족도 요약에 넣기」는 만족도 요약 칸만 채우고, 「후기 재료 저장」을 눌러야 저장된다', async () => {
  saveEvent.mockResolvedValue({ recheckCount: 0 });
  const user = userEvent.setup();
  render(<EventDetail id="e1" />);
  const summary = screen.getByLabelText('만족도 요약');
  await user.click(screen.getByRole('button', { name: '만족도 요약에 넣기' }));
  expect((summary as HTMLTextAreaElement).value).toContain('발표: 발표가 좋았다 (3명)');
  expect(saveEvent).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: '후기 재료 저장' }));
  await waitFor(() => expect(saveEvent).toHaveBeenCalledOnce());
  expect(saveEvent.mock.calls[0][1].surveySummary).toContain('발표: 발표가 좋았다 (3명)');
});
