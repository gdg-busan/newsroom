import type Anthropic from '@anthropic-ai/sdk';
import type { Firestore } from 'firebase-admin/firestore';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { fakeFirestore } from '@/shared/lib/firebase/fake-firestore.server';
import { eligibility, listModels, modelInfoFromCache } from './models.server';

const yes = { supported: true };
const no = { supported: false };
const caps = (over: Record<string, unknown> = {}) => ({
  structured_outputs: yes,
  image_input: yes,
  thinking: { supported: true, types: { adaptive: yes, enabled: yes } },
  effort: { supported: true, low: yes, medium: yes, high: yes, xhigh: no, max: yes },
  ...over,
});
const apiModel = (id: string, capabilities: unknown = caps()) => ({
  id,
  display_name: `이름 ${id}`,
  created_at: '2026-11-01T00:00:00Z',
  max_input_tokens: 200000,
  max_tokens: 64000,
  capabilities,
  type: 'model',
});

function fakeAnthropic(models: unknown[] | Error) {
  const list = vi.fn(() => {
    if (models instanceof Error) throw models;
    return (async function* () {
      yield* models;
    })();
  });
  // 갱신이 필요할 때만 클라이언트를 만든다(키가 없어도 저장 목록은 준다).
  const client = vi.fn(() => ({ models: { list } }) as unknown as Anthropic);
  return { client, list };
}

const NOW = new Date('2026-11-29T12:00:00Z');
const stored = (fetchedAt: string) => ({
  'system/claudeModels': {
    fetchedAt,
    models: [
      {
        id: 'claude-opus-5-5',
        displayName: 'Claude Opus 5.5',
        createdAt: '2026-10-01T00:00:00Z',
        maxInputTokens: 200000,
        maxTokens: 64000,
        eligible: { extract: true, eventPost: true, news: true, revise: true, survey: true },
        efforts: ['low', 'medium', 'high'],
      },
    ],
  },
});

afterEach(() => vi.restoreAllMocks());

describe('eligibility', () => {
  test('구조화 출력·effort·adaptive thinking이 있으면 기본 자격, 이미지 입력은 따로 본다', () => {
    expect(eligibility(caps())).toEqual({
      base: true,
      image: true,
      efforts: ['low', 'medium', 'high', 'max'],
    });
    expect(eligibility(caps({ image_input: no })).image).toBe(false);
  });

  test.each([
    ['구조화 출력', { structured_outputs: no }],
    ['effort', { effort: { supported: false } }],
    ['adaptive thinking', { thinking: { supported: true, types: { adaptive: no } } }],
  ])('%s이 없으면 기본 자격이 없다', (_, over) => {
    expect(eligibility(caps(over)).base).toBe(false);
  });

  test('형식이 깨진 capabilities는 모두 지원하지 않는 것으로 읽는다', () => {
    expect(eligibility(null)).toEqual({ base: false, image: false, efforts: [] });
    expect(eligibility({ effort: 'x', thinking: 1 })).toEqual({
      base: false,
      image: false,
      efforts: [],
    });
  });
});

describe('listModels', () => {
  test('저장한 지 24시간이 안 됐으면 API를 부르지 않고 저장 목록을 준다', async () => {
    const { db } = fakeFirestore(stored('2026-11-28T13:00:00Z'));
    const { client, list } = fakeAnthropic([]);
    const r = await listModels({ anthropic: client, db: db as unknown as Firestore, now: NOW });
    expect(list).not.toHaveBeenCalled();
    expect(client).not.toHaveBeenCalled();
    expect(r).toEqual({
      fetchedAt: '2026-11-28T13:00:00Z',
      stale: false,
      models: [
        {
          id: 'claude-opus-5-5',
          displayName: 'Claude Opus 5.5',
          createdAt: '2026-10-01T00:00:00Z',
          eligible: { extract: true, eventPost: true, news: true, revise: true, survey: true },
          efforts: ['low', 'medium', 'high'],
          priceKnown: true,
        },
      ],
    });
  });

  test('24시간이 넘었으면 새로 받아 저장하고, 기능이 모자란 모델은 뺀다', async () => {
    const { db } = fakeFirestore(stored('2026-11-28T11:00:00Z'));
    const { client, list } = fakeAnthropic([
      apiModel('claude-new-6'),
      apiModel('claude-text-only', caps({ image_input: no })),
      apiModel('claude-old', caps({ structured_outputs: no })),
    ]);
    const r = await listModels({ anthropic: client, db: db as unknown as Firestore, now: NOW });
    expect(list).toHaveBeenCalledOnce();
    // 제한 시간이 전체 대기를 넘지 않게 SDK 재시도를 끈다.
    expect(list).toHaveBeenCalledWith({ limit: 1000 }, { timeout: 8_000, maxRetries: 0 });
    expect(r.stale).toBe(false);
    expect(r.fetchedAt).toBe(NOW.toISOString());
    expect(
      r.models.map((m) => [m.id, m.eligible.eventPost, m.eligible.news, m.priceKnown]),
    ).toEqual([
      ['claude-new-6', true, true, false],
      ['claude-text-only', false, true, false],
    ]);
    const saved = (await db.doc('system/claudeModels').get()).data() as {
      fetchedAt: string;
      models: { id: string; maxInputTokens: number }[];
    };
    expect(saved.fetchedAt).toBe(NOW.toISOString());
    expect(saved.models.map((m) => [m.id, m.maxInputTokens])).toEqual([
      ['claude-new-6', 200000],
      ['claude-text-only', 200000],
    ]);
  });

  test('저장 목록이 없으면 처음 부를 때 받는다', async () => {
    const { db } = fakeFirestore();
    const { client } = fakeAnthropic([apiModel('claude-opus-5-5')]);
    const r = await listModels({ anthropic: client, db: db as unknown as Firestore, now: NOW });
    expect(r.models.map((m) => m.id)).toEqual(['claude-opus-5-5']);
  });

  test('새로 받지 못하면 저장 목록과 stale을 주고 오류 이름만 남긴다', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { db } = fakeFirestore(stored('2026-11-01T00:00:00Z'));
    const { client } = fakeAnthropic(new TypeError('secret detail'));
    const r = await listModels({ anthropic: client, db: db as unknown as Firestore, now: NOW });
    expect(r.stale).toBe(true);
    expect(r.fetchedAt).toBe('2026-11-01T00:00:00Z');
    expect(r.models.map((m) => m.id)).toEqual(['claude-opus-5-5']);
    expect(JSON.stringify(log.mock.calls)).not.toContain('secret detail');
    expect(log).toHaveBeenCalledWith('Claude 모델 목록 갱신 실패', { error: 'TypeError' });
  });

  test('받은 목록에 쓸 수 있는 모델이 없으면 저장 목록을 지키고 stale로 준다', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { db } = fakeFirestore(stored('2026-11-01T00:00:00Z'));
    const { client } = fakeAnthropic([apiModel('claude-old', caps({ structured_outputs: no }))]);
    const r = await listModels({ anthropic: client, db: db as unknown as Firestore, now: NOW });
    expect(r.stale).toBe(true);
    expect(r.fetchedAt).toBe('2026-11-01T00:00:00Z');
    expect(r.models.map((m) => m.id)).toEqual(['claude-opus-5-5']);
    expect(
      ((await db.doc('system/claudeModels').get()).data() as { fetchedAt: string }).fetchedAt,
    ).toBe('2026-11-01T00:00:00Z');
    expect(log).toHaveBeenCalledWith('Claude 모델 목록에 쓸 수 있는 모델이 없음', { received: 1 });
  });

  test('저장 목록도 없이 실패하면 빈 목록과 stale을 준다', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { client } = fakeAnthropic(new Error('down'));
    const r = await listModels({
      anthropic: client,
      db: fakeFirestore().db as unknown as Firestore,
      now: NOW,
    });
    expect(r).toEqual({ models: [], fetchedAt: null, stale: true });
  });
});

test('modelInfoFromCache는 저장 목록의 effort를 주고, 없는 모델은 null이다', async () => {
  const db = fakeFirestore(stored('2026-11-01T00:00:00Z')).db as unknown as Firestore;
  expect(await modelInfoFromCache(db, 'claude-opus-5-5')).toEqual({
    efforts: ['low', 'medium', 'high'],
  });
  expect(await modelInfoFromCache(db, 'claude-gone')).toBeNull();
  expect(await modelInfoFromCache(fakeFirestore().db as unknown as Firestore, 'x')).toBeNull();
});
