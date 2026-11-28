import { expect, test } from 'vitest';
import { parseCapacity, shouldDraftDeadlineReminder } from './registration';

test('정원 문자열에서 양의 정수만 뽑고 모호하면 null이다', () => {
  expect(parseCapacity('80명')).toBe(80);
  expect(parseCapacity('선착순 80명')).toBe(80);
  expect(parseCapacity('')).toBeNull();
  expect(parseCapacity('0')).toBeNull();
  expect(parseCapacity('약 80~100명')).toBeNull();
});

test('정원의 80% 이상이고 리마인드 글이 없을 때만 초안을 만든다', () => {
  expect(
    shouldDraftDeadlineReminder({ registeredCount: 64, capacity: 80, hasReminderPost: false }),
  ).toBe(true);
  expect(
    shouldDraftDeadlineReminder({ registeredCount: 63, capacity: 80, hasReminderPost: false }),
  ).toBe(false);
  expect(
    shouldDraftDeadlineReminder({ registeredCount: 80, capacity: 80, hasReminderPost: true }),
  ).toBe(false);
  expect(
    shouldDraftDeadlineReminder({ registeredCount: 80, capacity: null, hasReminderPost: false }),
  ).toBe(false);
  expect(
    shouldDraftDeadlineReminder({ registeredCount: null, capacity: 80, hasReminderPost: false }),
  ).toBe(false);
});
