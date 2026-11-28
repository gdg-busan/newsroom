import { expect, test } from 'vitest';
import { makeEvent } from './factories';
import { changedConfirmedKeys, confirmedPublicInfo } from './public-info';

test('확정되지 않은 값은 공개 정보에서 빠진다', () => {
  const e = makeEvent({
    date: { value: '2026-11-21', confirmed: true },
    venue: { value: '엘리스랩', confirmed: false },
  });
  expect(confirmedPublicInfo(e)).toEqual({ date: '2026-11-21' });
});

test('확정이어도 값이 비어 있으면 빠진다', () => {
  expect(confirmedPublicInfo(makeEvent({ date: { value: '', confirmed: true } }))).toEqual({});
});

test('확정을 해제해도 바뀐 키로 본다', () => {
  const prev = makeEvent({ date: { value: '2026-11-21', confirmed: true } });
  const next = makeEvent({ date: { value: '2026-11-21', confirmed: false } });
  expect(changedConfirmedKeys(prev, next)).toEqual(['date']);
});

test('확정된 값이 바뀌면 바뀐 키다', () => {
  const prev = makeEvent({ venue: { value: 'A', confirmed: true } });
  const next = makeEvent({ venue: { value: 'B', confirmed: true } });
  expect(changedConfirmedKeys(prev, next)).toEqual(['venue']);
});

test('확정된 적 없는 값의 변경은 무시한다', () => {
  const prev = makeEvent({ venue: { value: 'A', confirmed: false } });
  const next = makeEvent({ venue: { value: 'B', confirmed: false } });
  expect(changedConfirmedKeys(prev, next)).toEqual([]);
});
