// @vitest-environment node
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, test } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'gdg-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'config/settings'), { allowlist: ['a@gdg.dev'] });
    await setDoc(doc(ctx.firestore(), 'events/e1'), { title: 't' });
    await setDoc(doc(ctx.firestore(), 'system/meta'), { instagram: { token: 'secret' } });
  });
});

afterAll(() => env?.cleanup());

test('허용 목록의 인증된 사용자는 events를 읽고 쓴다', async () => {
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(setDoc(doc(db, 'events/e1'), { title: 't' }));
  await assertSucceeds(getDoc(doc(db, 'events/e1')));
});

test('허용 목록에 없는 사용자는 아무것도 읽지 못한다', async () => {
  const db = env
    .authenticatedContext('u2', { email: 'x@gmail.com', email_verified: true })
    .firestore();
  await assertFails(getDoc(doc(db, 'events/e1')));
  await assertFails(getDoc(doc(db, 'config/settings')));
});

test('이메일 미인증 사용자는 거부된다', async () => {
  const db = env
    .authenticatedContext('u3', { email: 'a@gdg.dev', email_verified: false })
    .firestore();
  await assertFails(getDoc(doc(db, 'events/e1')));
});

test('비로그인 사용자는 거부된다', async () => {
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), 'events/e1')));
});

test('운영진도 system/meta를 읽고 쓸 수 없다', async () => {
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertFails(getDoc(doc(db, 'system/meta')));
  await assertFails(setDoc(doc(db, 'system/meta'), { instagram: null }));
  await assertFails(setDoc(doc(db, 'system/other'), { x: 1 }));
});

test('운영진은 여전히 events를 읽고 쓰고 하위 문서에도 접근한다', async () => {
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(setDoc(doc(db, 'events/e2'), { title: 't' }));
  await assertSucceeds(getDoc(doc(db, 'events/e2')));
  await assertSucceeds(setDoc(doc(db, 'events/e2/private/ops'), { memo: 'm' }));
  await assertSucceeds(getDoc(doc(db, 'config/settings')));
});

test('webhookDeliveries는 운영진이 읽을 수만 있고 쓰지 못한다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'webhookDeliveries/d1'), { receivedAt: 'x' });
  });
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(getDoc(doc(db, 'webhookDeliveries/d1')));
  await assertFails(setDoc(doc(db, 'webhookDeliveries/d2'), { receivedAt: 'x' }));
  await assertFails(setDoc(doc(db, 'webhookDeliveries/d1'), { receivedAt: 'y' }));
});
