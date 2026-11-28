import { expect, test } from 'vitest';
import { carryOverTasks } from './carry-over';
import { makeTask } from './factories';

test('같은 행사의 열린 할 일만 기한 순으로 넘어온다', () => {
  const tasks = [
    makeTask({ id: 't1', eventId: 'e1', status: 'open', due: '2026-12-05' }),
    makeTask({ id: 't2', eventId: 'e1', status: 'done' }),
    makeTask({ id: 't3', eventId: 'e2', status: 'open' }),
    makeTask({ id: 't4', eventId: 'e1', status: 'open', due: null }),
    makeTask({ id: 't5', eventId: 'e1', status: 'open', due: '2026-12-01' }),
  ];
  expect(carryOverTasks(tasks, 'e1').map((t) => t.id)).toEqual(['t5', 't1', 't4']);
});

test('일반 회의는 행사가 없는 할 일끼리 넘어온다', () => {
  const tasks = [makeTask({ id: 't1', eventId: null }), makeTask({ id: 't2', eventId: 'e1' })];
  expect(carryOverTasks(tasks, null).map((t) => t.id)).toEqual(['t1']);
});
