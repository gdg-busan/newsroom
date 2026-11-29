import Anthropic from '@anthropic-ai/sdk';
import { describe, expect, test, vi } from 'vitest';
import { z } from 'zod';
import {
  BudgetExceededError,
  ClaudeContinuationLimitError,
  ClaudeFormatError,
  ClaudeRefusalError,
  createClaudeCaller,
} from './client.server';

type Reply = {
  stop_reason?: string;
  content?: unknown[];
  usage?: Record<string, unknown>;
};

function fakeAnthropic(...replies: Reply[]) {
  const requests: Record<string, unknown>[] = [];
  const create = vi.fn(async (body: Record<string, unknown>) => {
    requests.push(structuredClone(body));
    return { content: [], usage: { input_tokens: 0, output_tokens: 0 }, ...replies.shift() };
  });
  const client = { beta: { messages: { create } } } as unknown as Anthropic;
  return { client, create, requests };
}

const text = (t: string) => ({ type: 'text', text: t });
const room = async () => ({ spentUsd: 0, capUsd: 100 });
const noChoice = async () => ({ default: null, byKind: {} });
const opts = {
  kind: 'news',
  system: 's',
  prompt: 'p',
  schema: z.object({ a: z.number() }),
  effort: 'high',
} as const;

describe('createClaudeCaller', () => {
  test('거부 응답이면 ClaudeRefusalError를 던지고 사용량은 기록한다', async () => {
    const fake = fakeAnthropic({
      stop_reason: 'refusal',
      usage: { input_tokens: 10, output_tokens: 0 },
    });
    const record = vi.fn();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: record,
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).rejects.toBeInstanceOf(ClaudeRefusalError);
    expect(record).toHaveBeenCalledOnce();
  });

  test('한도를 넘으면 API를 부르지 않는다', async () => {
    const fake = fakeAnthropic();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: vi.fn(),
      getSpentAndCap: async () => ({ spentUsd: 85, capUsd: 100 }),
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).rejects.toBeInstanceOf(BudgetExceededError);
    expect(fake.create).not.toHaveBeenCalled();
  });

  test('구조화 응답을 파싱해 돌려주고 요청 형식을 지킨다', async () => {
    const fake = fakeAnthropic({
      stop_reason: 'end_turn',
      content: [{ type: 'thinking', thinking: 'x' }, text('{"a":1}')],
      usage: { input_tokens: 1_000_000, output_tokens: 0 },
    });
    const record = vi.fn();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: record,
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).resolves.toEqual({ a: 1 });
    const body = fake.requests[0];
    expect(body).toMatchObject({
      model: 'claude-opus-5-5',
      max_tokens: 16000,
      system: 's',
      fallbacks: 'default',
      betas: ['server-side-fallback-2026-07-01'],
      // Opus 4.6~4.8·Sonnet 4.6은 thinking을 생략하면 thinking 없이 돈다.
      thinking: { type: 'adaptive' },
      output_config: { effort: 'high', format: { type: 'json_schema' } },
    });
    expect(body).not.toHaveProperty('temperature');
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'news', inputTokens: 1_000_000, costUsd: 4 }),
    );
  });

  test('스키마에 맞지 않으면 ClaudeFormatError이고 사용량은 기록한다', async () => {
    const fake = fakeAnthropic({ stop_reason: 'end_turn', content: [text('{"a":"x"}')] });
    const record = vi.fn();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: record,
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).rejects.toBeInstanceOf(ClaudeFormatError);
    expect(record).toHaveBeenCalledOnce();
  });

  test('pause_turn이면 이어서 요청하고 사용량을 한 건으로 합친다', async () => {
    const paused = [{ type: 'server_tool_use', id: 't', name: 'web_search', input: {} }];
    const fake = fakeAnthropic(
      {
        stop_reason: 'pause_turn',
        content: paused,
        usage: {
          input_tokens: 100,
          output_tokens: 10,
          server_tool_use: { web_search_requests: 2 },
        },
      },
      {
        stop_reason: 'end_turn',
        content: [text('검색 중...'), text('{"a":2}')],
        usage: {
          input_tokens: 200,
          output_tokens: 20,
          server_tool_use: { web_search_requests: 1 },
        },
      },
    );
    const record = vi.fn();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: record,
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    const tools = [
      { type: 'web_search_20260209', name: 'web_search' },
    ] as Anthropic.Messages.ToolUnion[];
    await expect(caller.structured({ ...opts, tools })).resolves.toEqual({ a: 2 });
    expect(fake.create).toHaveBeenCalledTimes(2);
    expect(fake.requests[1].messages).toEqual([
      { role: 'user', content: 'p' },
      { role: 'assistant', content: paused },
    ]);
    expect(record).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ inputTokens: 300, outputTokens: 30, webSearches: 3 }),
    );
  });

  test('이어 요청 중 SDK 오류가 나도 앞 턴 사용량을 한 건 기록하고 원래 오류를 던진다', async () => {
    const boom = new Error('429');
    const fake = fakeAnthropic({
      stop_reason: 'pause_turn',
      content: [{ type: 'server_tool_use', id: 't', name: 'web_search', input: {} }],
      usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 2 } },
    });
    fake.create.mockImplementationOnce(fake.create.getMockImplementation() as never);
    fake.create.mockRejectedValueOnce(boom);
    const record = vi.fn();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: record,
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).rejects.toBe(boom);
    expect(record).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(
      expect.objectContaining({ inputTokens: 100, outputTokens: 10, webSearches: 2 }),
    );
  });

  test('pause_turn이 한도를 넘으면 ClaudeContinuationLimitError이고 사용량은 한 건이다', async () => {
    const pause = {
      stop_reason: 'pause_turn',
      content: [text('검색 중')],
      usage: { input_tokens: 1, output_tokens: 1 },
    };
    const fake = fakeAnthropic(pause, pause, pause, pause, pause, pause);
    const record = vi.fn();
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: record,
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).rejects.toBeInstanceOf(ClaudeContinuationLimitError);
    expect(record).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ inputTokens: 6 }));
  });

  test('max_tokens로 잘린 응답은 오류 메시지에 max_tokens를 밝힌다', async () => {
    const fake = fakeAnthropic({ stop_reason: 'max_tokens', content: [text('{"a":')] });
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: vi.fn(),
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    const err = await caller.structured(opts).catch((e) => e);
    expect(err).toBeInstanceOf(ClaudeFormatError);
    expect(err.message).toContain('max_tokens');
  });

  test('사용량 기록이 실패해도 성공한 결과는 돌려준다', async () => {
    const fake = fakeAnthropic({ stop_reason: 'end_turn', content: [text('{"a":3}')] });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: vi.fn().mockRejectedValue(new Error('firestore down')),
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await expect(caller.structured(opts)).resolves.toEqual({ a: 3 });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
  });
  test('이미지를 넘기면 사용자 메시지에서 글보다 앞에 이미지 블록으로 붙인다', async () => {
    const fake = fakeAnthropic({ stop_reason: 'end_turn', content: [text('{"a":1}')] });
    const caller = createClaudeCaller({
      anthropic: fake.client,
      recordUsage: vi.fn(),
      getSpentAndCap: room,
      getModelSettings: noChoice,
    });
    await caller.structured({
      ...opts,
      images: [
        { mediaType: 'image/jpeg', data: 'AAA' },
        { mediaType: 'image/jpeg', data: 'BBB' },
      ],
    });
    expect(fake.requests[0].messages).toEqual([
      {
        role: 'user',
        content: [
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAA' } },
          { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'BBB' } },
          { type: 'text', text: 'p' },
        ],
      },
    ]);
  });

  describe('작업별 모델', () => {
    const notFound = () => new Anthropic.NotFoundError(404, {}, 'model not found', new Headers());
    const badRequest = () =>
      new Anthropic.BadRequestError(400, {}, 'tool not supported', new Headers());
    const ok = { stop_reason: 'end_turn', content: [text('{"a":1}')] };
    const pick =
      (byKind: Record<string, string>, d: string | null = null) =>
      async () => ({
        default: d,
        byKind,
      });

    test('작업 종류에 고른 모델로 부르고, fallbacks 미지원 모델에는 fallbacks·beta를 보내지 않는다', async () => {
      const fake = fakeAnthropic({ ...ok, usage: { input_tokens: 1_000_000, output_tokens: 0 } });
      const record = vi.fn();
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: record,
        getSpentAndCap: room,
        getModelSettings: pick({ news: 'claude-haiku-4-5' }, 'claude-opus-5'),
      });
      await caller.structured(opts);
      expect(fake.requests[0].model).toBe('claude-haiku-4-5');
      expect(fake.requests[0]).not.toHaveProperty('fallbacks');
      expect(fake.requests[0]).not.toHaveProperty('betas');
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'claude-haiku-4-5', costUsd: 1 }),
      );
    });

    test('가격표에 없는 모델은 최고가로 사용량을 기록한다', async () => {
      const fake = fakeAnthropic({ ...ok, usage: { input_tokens: 1_000_000, output_tokens: 0 } });
      const record = vi.fn();
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: record,
        getSpentAndCap: room,
        getModelSettings: pick({}, 'claude-new-9'),
      });
      await caller.structured(opts);
      expect(record).toHaveBeenCalledWith(
        expect.objectContaining({ model: 'claude-new-9', costUsd: 10 }),
      );
    });

    test('고른 모델이 404이면 기본 모델로 한 번 다시 부르고 모델 id와 오류 이름만 남긴다', async () => {
      const fake = fakeAnthropic(ok);
      fake.create.mockRejectedValueOnce(notFound());
      const record = vi.fn();
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: record,
        getSpentAndCap: room,
        getModelSettings: pick({ news: 'claude-gone-1' }, 'claude-sonnet-5-5'),
      });
      await expect(caller.structured(opts)).resolves.toEqual({ a: 1 });
      expect(fake.create.mock.calls.map(([r]) => r.model)).toEqual([
        'claude-gone-1',
        'claude-sonnet-5-5',
      ]);
      expect(spy).toHaveBeenCalledWith('Claude 모델 대체', {
        kind: 'news',
        model: 'claude-gone-1',
        error: 'NotFoundError',
      });
      expect(record).toHaveBeenCalledOnce();
      expect(record).toHaveBeenCalledWith(expect.objectContaining({ model: 'claude-sonnet-5-5' }));
      spy.mockRestore();
    });

    test('기본 모델이 없으면 claude-opus-5-5로 다시 부르고, 청구된 턴은 실제 쓴 모델 가격으로 각각 기록한다', async () => {
      const fake = fakeAnthropic(
        {
          stop_reason: 'pause_turn',
          content: [text('검색 중')],
          usage: { input_tokens: 1_000_000, output_tokens: 0 },
        },
        { ...ok, usage: { input_tokens: 1_000_000, output_tokens: 0 } },
      );
      fake.create.mockImplementationOnce(fake.create.getMockImplementation() as never);
      fake.create.mockRejectedValueOnce(badRequest());
      const record = vi.fn();
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: record,
        getSpentAndCap: room,
        getModelSettings: pick({ news: 'claude-sonnet-4-6' }),
      });
      await expect(caller.structured(opts)).resolves.toEqual({ a: 1 });
      expect(fake.create.mock.calls.map(([r]) => r.model)).toEqual([
        'claude-sonnet-4-6',
        'claude-sonnet-4-6',
        'claude-opus-5-5',
      ]);
      expect(fake.create.mock.calls[2][0].messages).toEqual([{ role: 'user', content: 'p' }]);
      expect(record.mock.calls.map(([l]) => [l.model, l.costUsd])).toEqual([
        ['claude-sonnet-4-6', 3],
        ['claude-opus-5-5', 4],
      ]);
      spy.mockRestore();
    });

    test('운영진이 정한 기본 모델이 404이면 claude-opus-5-5로 한 번 다시 부르고 시도마다 기록한다', async () => {
      const fake = fakeAnthropic(
        {
          stop_reason: 'pause_turn',
          content: [text('검색 중')],
          usage: { input_tokens: 1_000_000, output_tokens: 0 },
        },
        { ...ok, usage: { input_tokens: 1_000_000, output_tokens: 0 } },
      );
      fake.create.mockImplementationOnce(fake.create.getMockImplementation() as never);
      fake.create.mockRejectedValueOnce(notFound());
      const record = vi.fn();
      const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: record,
        getSpentAndCap: room,
        getModelSettings: pick({}, 'claude-opus-4-6'),
      });
      await expect(caller.structured(opts)).resolves.toEqual({ a: 1 });
      expect(fake.create.mock.calls.map(([r]) => r.model)).toEqual([
        'claude-opus-4-6',
        'claude-opus-4-6',
        'claude-opus-5-5',
      ]);
      expect(spy).toHaveBeenCalledWith('Claude 모델 대체', {
        kind: 'news',
        model: 'claude-opus-4-6',
        error: 'NotFoundError',
      });
      expect(record.mock.calls.map(([l]) => [l.model, l.costUsd])).toEqual([
        ['claude-opus-4-6', 5],
        ['claude-opus-5-5', 4],
      ]);
      spy.mockRestore();
    });

    test('기본 모델이 400이면 다시 부르지 않는다', async () => {
      const fake = fakeAnthropic();
      fake.create.mockRejectedValueOnce(badRequest());
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: vi.fn(),
        getSpentAndCap: room,
        getModelSettings: pick({}, 'claude-opus-4-6'),
      });
      await expect(caller.structured(opts)).rejects.toBeInstanceOf(Anthropic.BadRequestError);
      expect(fake.create).toHaveBeenCalledOnce();
    });

    test('claude-opus-5-5가 실패하거나 다른 오류면 다시 부르지 않는다', async () => {
      const a = fakeAnthropic();
      a.create.mockRejectedValueOnce(notFound());
      const onDefault = createClaudeCaller({
        anthropic: a.client,
        recordUsage: vi.fn(),
        getSpentAndCap: room,
        getModelSettings: pick({}),
      });
      await expect(onDefault.structured(opts)).rejects.toBeInstanceOf(Anthropic.NotFoundError);
      expect(a.create).toHaveBeenCalledOnce();

      const b = fakeAnthropic();
      const boom = new Error('500');
      b.create.mockRejectedValueOnce(boom);
      const other = createClaudeCaller({
        anthropic: b.client,
        recordUsage: vi.fn(),
        getSpentAndCap: room,
        getModelSettings: pick({ news: 'claude-haiku-4-5' }),
      });
      await expect(other.structured(opts)).rejects.toBe(boom);
      expect(b.create).toHaveBeenCalledOnce();
    });

    test('모델 정보가 있으면 지원하는 effort로 낮추고, 없으면 그대로 보낸다', async () => {
      const fake = fakeAnthropic(ok, ok);
      const info = vi.fn(async (m: string) =>
        m === 'claude-haiku-4-5' ? { efforts: ['low', 'medium'] } : null,
      );
      const caller = createClaudeCaller({
        anthropic: fake.client,
        recordUsage: vi.fn(),
        getSpentAndCap: room,
        getModelSettings: pick({ news: 'claude-haiku-4-5' }),
        getModelInfo: info,
      });
      await caller.structured(opts);
      await caller.structured({ ...opts, kind: 'revise' });
      expect(fake.requests.map((r) => (r.output_config as { effort: string }).effort)).toEqual([
        'medium',
        'high',
      ]);
    });
  });
});
