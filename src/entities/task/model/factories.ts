import type { Task } from './schema';

export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    title: '테스트 할 일',
    assigneeEmail: null,
    due: null,
    status: 'open',
    eventId: null,
    meetingId: 'm1',
    carriedFrom: [],
    ...overrides,
  };
}
