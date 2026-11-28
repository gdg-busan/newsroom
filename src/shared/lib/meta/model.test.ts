import { expect, test } from 'vitest';
import { canAutoPublish, type MetaAccountStatus, metaWarning } from './model';

const NOW = new Date('2026-11-28T00:00:00Z');
const acct = (o: Partial<MetaAccountStatus> = {}): MetaAccountStatus => ({
  username: 'gdgbusan',
  expiresAt: '2027-01-27T00:00:00.000Z',
  refreshedAt: '2026-11-01T00:00:00Z',
  refreshFailedAt: null,
  ...o,
});

test('만료 없는(null) 인스타그램과 유효한 스레드면 자동 발행할 수 있다', () => {
  expect(canAutoPublish({ instagram: acct({ expiresAt: null }), threads: acct() }, NOW)).toBe(true);
});

test('만료 없는 연결은 갱신 실패 기록이 있어도 경고하지 않는다', () => {
  expect(
    metaWarning(acct({ expiresAt: null, refreshFailedAt: '2026-11-27T00:00:00Z' }), NOW),
  ).toBeNull();
});
