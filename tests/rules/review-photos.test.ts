// @vitest-environment node
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { Bytes, deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { afterAll, beforeAll, test } from 'vitest';

let env: RulesTestEnvironment;
const EMAIL = 'a@gdg.dev';

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'gdg-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'config/settings'), { allowlist: [EMAIL] });
  });
});

afterAll(() => env?.cleanup());

const operator = () =>
  env.authenticatedContext('u1', { email: EMAIL, email_verified: true }).firestore();
const stranger = () =>
  env.authenticatedContext('u2', { email: 'x@gmail.com', email_verified: true }).firestore();
const bytes = (n: number) => Bytes.fromUint8Array(new Uint8Array(n));
const photo = (thumbSize = 30_000) => ({
  thumb: bytes(thumbSize),
  width: 1080,
  height: 1350,
  size: 700_000,
  uploadedAt: '2026-11-29T10:00:00.000Z',
  uploadedBy: EMAIL,
  selectedOrder: null,
  usedByPostId: null,
});

test('운영진은 999,999바이트 원본과 미리보기를 쓰고 읽고 고르고 지운다', async () => {
  const db = operator();
  await assertSucceeds(setDoc(doc(db, 'events/e1/photos/p1'), photo()));
  await assertSucceeds(setDoc(doc(db, 'events/e1/photos/p1/blob/full'), { data: bytes(999_999) }));
  await assertSucceeds(getDoc(doc(db, 'events/e1/photos/p1/blob/full')));
  await assertSucceeds(updateDoc(doc(db, 'events/e1/photos/p1'), { selectedOrder: 1 }));
  await assertSucceeds(deleteDoc(doc(db, 'events/e1/photos/p1/blob/full')));
  await assertSucceeds(deleteDoc(doc(db, 'events/e1/photos/p1')));
});

test('원본이 1,000,000바이트를 넘으면 거부한다', async () => {
  await assertFails(
    setDoc(doc(operator(), 'events/e1/photos/p2/blob/full'), { data: bytes(1_000_001) }),
  );
});

test('운영진이 아니면 쓰지도 읽지도 못한다', async () => {
  const db = stranger();
  await assertFails(setDoc(doc(db, 'events/e1/photos/p3'), photo()));
  await assertFails(setDoc(doc(db, 'events/e1/photos/p3/blob/full'), { data: bytes(10) }));
  await assertFails(getDoc(doc(db, 'events/e1/photos/p1')));
});

test('미리보기가 100,000바이트를 넘거나 정한 키 밖이면 거부한다', async () => {
  const db = operator();
  await assertFails(setDoc(doc(db, 'events/e1/photos/p4'), photo(100_001)));
  await assertFails(setDoc(doc(db, 'events/e1/photos/p4'), { ...photo(), extra: 1 }));
  await assertFails(
    setDoc(doc(db, 'events/e1/photos/p4/blob/full'), { data: bytes(10), extra: 1 }),
  );
  await assertFails(setDoc(doc(db, 'events/e1/photos/p4/blob/other'), { data: bytes(10) }));
  await assertFails(setDoc(doc(db, 'events/e1/photos/p4/x/y'), { data: bytes(10) }));
});

test('다른 사람 이름으로 올리지 못한다', async () => {
  await assertFails(
    setDoc(doc(operator(), 'events/e1/photos/p5'), { ...photo(), uploadedBy: 'b@gdg.dev' }),
  );
});

test('행사 문서와 다른 하위 문서는 그대로 쓴다', async () => {
  const db = operator();
  await assertSucceeds(setDoc(doc(db, 'events/e9'), { title: 't' }));
  await assertSucceeds(setDoc(doc(db, 'events/e9/private/ops'), { memo: 'm' }));
});

test('고를 때 올린 사람과 올린 시각은 바꾸지 못한다', async () => {
  const db = operator();
  await assertSucceeds(setDoc(doc(db, 'events/e1/photos/p6'), photo()));
  await assertFails(updateDoc(doc(db, 'events/e1/photos/p6'), { uploadedBy: 'b@gdg.dev' }));
  await assertFails(
    updateDoc(doc(db, 'events/e1/photos/p6'), { uploadedAt: '2026-12-01T00:00:00.000Z' }),
  );
  await assertSucceeds(updateDoc(doc(db, 'events/e1/photos/p6'), { selectedOrder: 2 }));
});
