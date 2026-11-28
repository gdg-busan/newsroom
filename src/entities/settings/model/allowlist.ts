/** 쉼표·줄바꿈으로 나누고 소문자로 바꾸며 공백·중복을 없앤다. */
export function normalizeAllowlist(input: string): string[] {
  const emails = input
    .split(/[,\n]/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(emails)];
}

/** 본인이거나 남는 사람이 0명이면 거짓. */
export function canRemoveFromAllowlist(
  allowlist: string[],
  email: string,
  selfEmail: string,
): boolean {
  return (
    email.toLowerCase() !== selfEmail.toLowerCase() &&
    allowlist.some((e) => e.toLowerCase() !== email.toLowerCase())
  );
}
