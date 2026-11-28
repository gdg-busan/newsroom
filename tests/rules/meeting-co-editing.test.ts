// @vitest-environment node
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import type { Firestore } from 'firebase/firestore';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';
import { type Block, LOCK_MS } from '@/entities/meeting';

let current: Firestore;
vi.mock('@/shared/lib/firebase', () => ({ getDb: () => current }));

let env: RulesTestEnvironment;
let dbA: Firestore;
let dbB: Firestore;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'gdg-rules-test',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(doc(ctx.firestore(), 'config/settings'), { allowlist: ['a@gdg.dev', 'b@gdg.dev'] }),
  );
  dbA = env
    .authenticatedContext('a', { email: 'a@gdg.dev', email_verified: true })
    .firestore() as unknown as Firestore;
  dbB = env
    .authenticatedContext('b', { email: 'b@gdg.dev', email_verified: true })
    .firestore() as unknown as Firestore;
});

afterAll(() => env?.cleanup());

test('한쪽의 입력이 다른 쪽에 보이고, 편집 중인 블록은 다른 쪽이 잠그지 못한다', async () => {
  const { addBlock, claimBlock, releaseBlock, saveBlockText, subscribeBlocks } = await import(
    '@/entities/meeting'
  );
  current = dbA;
  const blockId = await addBlock('m1', 'memo', 'a@gdg.dev');

  let seenByB: Block[] = [];
  current = dbB;
  const unsubscribe = subscribeBlocks(
    'm1',
    (b) => (seenByB = b),
    (e) => {
      throw e;
    },
  );

  current = dbA;
  expect(await claimBlock('m1', blockId, 'a@gdg.dev')).toBe(true);
  await saveBlockText('m1', blockId, '안녕', 'a@gdg.dev');
  await vi.waitFor(() =>
    expect(seenByB[0]).toMatchObject({ text: '안녕', editingBy: 'a@gdg.dev' }),
  );

  current = dbB;
  expect(await claimBlock('m1', blockId, 'b@gdg.dev')).toBe(false);

  current = dbA;
  await releaseBlock('m1', blockId, 'a@gdg.dev');
  await vi.waitFor(() => expect(seenByB[0].editingBy).toBeNull());
  current = dbB;
  expect(await claimBlock('m1', blockId, 'b@gdg.dev')).toBe(true);
  unsubscribe();
});

test('잠금을 쥐지 못한 쪽의 저장은 거절되고, 만료 뒤 다른 사람이 잠그면 이전 편집자의 저장도 거절된다', async () => {
  const { addBlock, claimBlock, saveBlockText } = await import('@/entities/meeting');
  current = dbA;
  const blockId = await addBlock('m2', 'memo', 'a@gdg.dev');
  expect(await claimBlock('m2', blockId, 'a@gdg.dev')).toBe(true);
  await saveBlockText('m2', blockId, 'A의 글', 'a@gdg.dev');

  current = dbB;
  expect(await saveBlockText('m2', blockId, 'B의 글', 'b@gdg.dev')).toBe(false);

  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + LOCK_MS + 1);
  try {
    expect(await claimBlock('m2', blockId, 'b@gdg.dev')).toBe(true);
    expect(await saveBlockText('m2', blockId, 'B의 글', 'b@gdg.dev')).toBe(true);
    current = dbA;
    expect(await saveBlockText('m2', blockId, 'A의 늦은 글', 'a@gdg.dev')).toBe(false);
  } finally {
    vi.restoreAllMocks();
  }
  const snap = await getDoc(doc(dbA, 'meetings/m2/blocks', blockId));
  expect(snap.data()?.text).toBe('B의 글');
});
