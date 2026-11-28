/** 신청 인원이 정원의 이 비율 이상이면 마감 리마인드 초안을 만든다. */
export const REMINDER_THRESHOLD = 0.8;

/** 숫자만 뽑아 양의 정수면 돌려준다. 숫자가 둘 이상이면(범위 등) 모호하므로 `null`이다. */
export function parseCapacity(value: string): number | null {
  const numbers = value.match(/\d+/g);
  if (numbers?.length !== 1) return null;
  const n = Number(numbers[0]);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function shouldDraftDeadlineReminder(input: {
  registeredCount: number | null;
  capacity: number | null;
  hasReminderPost: boolean;
}): boolean {
  const { registeredCount, capacity, hasReminderPost } = input;
  if (hasReminderPost || registeredCount === null || capacity === null) return false;
  return registeredCount >= capacity * REMINDER_THRESHOLD;
}
