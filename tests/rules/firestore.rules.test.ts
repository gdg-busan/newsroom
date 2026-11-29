// @vitest-environment node
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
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

test('usageLogs는 운영진이 읽을 수만 있고 쓰거나 지우지 못한다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'usageLogs/l1'), { monthKey: '2026-11', costUsd: 1 });
  });
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(getDoc(doc(db, 'usageLogs/l1')));
  await assertFails(setDoc(doc(db, 'usageLogs/l2'), { monthKey: '2026-11', costUsd: 0 }));
  await assertFails(deleteDoc(doc(db, 'usageLogs/l1')));
});

test('Claude 모델: 운영진은 config/settings.claudeModels를 쓰지만 system/claudeModels는 읽고 쓰지 못한다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'system/claudeModels'), { fetchedAt: 'x', models: [] });
  });
  const op = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(
    setDoc(
      doc(op, 'config/settings'),
      { claudeModels: { default: 'claude-sonnet-5-5', byKind: { news: 'claude-opus-5-5' } } },
      { mergeFields: ['claudeModels'] },
    ),
  );
  await assertFails(getDoc(doc(op, 'system/claudeModels')));
  await assertFails(setDoc(doc(op, 'system/claudeModels'), { fetchedAt: 'y', models: [] }));

  const other = env
    .authenticatedContext('u2', { email: 'x@gmail.com', email_verified: true })
    .firestore();
  await assertFails(
    setDoc(
      doc(other, 'config/settings'),
      { claudeModels: { default: 'x', byKind: {} } },
      { mergeFields: ['claudeModels'] },
    ),
  );
});

test('config는 settings 문서만 쓸 수 있다', async () => {
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertFails(setDoc(doc(db, 'config/other'), { allowlist: ['a@gdg.dev'] }));
  await assertSucceeds(getDoc(doc(db, 'config/settings')));
});

test('설정 화면: 운영진은 설정 필드·문체 샘플을 쓰고 사용 로그를 읽지만, 비운영진은 못 한다', async () => {
  const op = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(
    setDoc(doc(op, 'config/settings'), { allowlist: arrayUnion('b@example.com') }, { merge: true }),
  );
  await assertSucceeds(
    setDoc(
      doc(op, 'config/settings'),
      { allowlist: arrayRemove('b@example.com') },
      { merge: true },
    ),
  );
  await assertSucceeds(
    setDoc(
      doc(op, 'config/settings'),
      { monthlyCapUsd: 50, bannedPhrases: ['x'] },
      { merge: true },
    ),
  );
  const sample = await addDoc(collection(op, 'styleSamples'), { channel: 'threads', text: 't' });
  await assertSucceeds(deleteDoc(sample));
  await assertSucceeds(
    getDocs(query(collection(op, 'usageLogs'), where('monthKey', '==', '2026-11'))),
  );

  const other = env
    .authenticatedContext('u2', { email: 'x@gmail.com', email_verified: true })
    .firestore();
  await assertFails(setDoc(doc(other, 'config/settings'), { monthlyCapUsd: 1 }, { merge: true }));
  await assertFails(
    getDocs(query(collection(other, 'usageLogs'), where('monthKey', '==', '2026-11'))),
  );
});

test('allowlist 쓰기: 빈 목록과 본인 제거는 거부하고 다른 운영진 제거는 허용한다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'config/settings'), {
      allowlist: ['a@gdg.dev', 'c@example.com'],
    });
  });
  const db = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  const ref = doc(db, 'config/settings');
  await assertFails(setDoc(ref, { allowlist: [] }, { merge: true }));
  await assertFails(setDoc(ref, { allowlist: arrayRemove('a@gdg.dev') }, { merge: true }));
  await assertFails(setDoc(ref, { allowlist: ['c@example.com'] }, { merge: true }));
  await assertSucceeds(setDoc(ref, { monthlyCapUsd: 70 }, { merge: true }));
  await assertSucceeds(setDoc(ref, { allowlist: arrayRemove('c@example.com') }, { merge: true }));
});

test('행사 삭제: 운영진은 행사와 운영 정보를 지우고 비운영진·비로그인은 지우지 못한다', async () => {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'events/del1'), { title: 't' });
    await setDoc(doc(ctx.firestore(), 'events/del1/private/ops'), { budget: '' });
  });
  const outsider = env
    .authenticatedContext('u2', { email: 'x@gmail.com', email_verified: true })
    .firestore();
  await assertFails(deleteDoc(doc(outsider, 'events/del1')));
  await assertFails(deleteDoc(doc(env.unauthenticatedContext().firestore(), 'events/del1')));
  const op = env
    .authenticatedContext('u1', { email: 'a@gdg.dev', email_verified: true })
    .firestore();
  await assertSucceeds(deleteDoc(doc(op, 'events/del1/private/ops')));
  await assertSucceeds(deleteDoc(doc(op, 'events/del1')));
});
