import type { Task } from './schema';

/** 같은 행사(일반 회의는 `null`끼리)의 열린 할 일을 기한 오름차순으로, 기한 없는 것은 뒤에 둔다. */
export function carryOverTasks(tasks: Task[], eventId: string | null): Task[] {
  return tasks
    .filter((t) => t.eventId === eventId && t.status === 'open')
    .sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'));
}
