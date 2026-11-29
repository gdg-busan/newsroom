import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';
import { serverEnv } from '@/shared/config/env.server';
import { canRun } from './budget';
import {
  type ClaudeModelSettings,
  clampEffort,
  FALLBACK_MODELS,
  fallbackModelOf,
  modelFor,
} from './model-choice';
import { DEFAULT_MODEL } from './pricing';
import { costUsd, type UsageKind, type UsageLog } from './usage';

const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MAX_CONTINUATIONS = 5;

export class ClaudeRefusalError extends Error {}
export class ClaudeFormatError extends Error {}
export class BudgetExceededError extends Error {}
export class ClaudeContinuationLimitError extends Error {}

type StructuredOpts<T> = {
  kind: UsageKind;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  effort: 'medium' | 'high';
  tools?: Anthropic.Messages.ToolUnion[];
  /** 사용자 메시지의 글 앞에 붙일 이미지(base64). */
  images?: { mediaType: 'image/jpeg'; data: string }[];
};
type Effort = NonNullable<Anthropic.Beta.BetaOutputConfig['effort']>;

export interface ClaudeCaller {
  structured<T>(opts: StructuredOpts<T>): Promise<T>;
}

type Deps = {
  anthropic: Anthropic;
  recordUsage(log: Omit<UsageLog, 'id'>): Promise<void>;
  getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }>;
  getModelSettings(): Promise<ClaudeModelSettings>;
  /** 모델 목록 캐시의 기능 정보. 없거나 `null`이면 `effort`를 그대로 보낸다. */
  getModelInfo?(model: string): Promise<{ efforts: string[] } | null>;
};

export function createClaudeCaller({
  anthropic,
  recordUsage,
  getSpentAndCap,
  getModelSettings,
  getModelInfo,
}: Deps): ClaudeCaller {
  return {
    async structured(opts) {
      const { kind } = opts;
      const { spentUsd, capUsd } = await getSpentAndCap();
      if (!canRun(kind, spentUsd, capUsd)) {
        throw new BudgetExceededError(
          `월 한도를 넘었습니다 (${kind}: $${spentUsd.toFixed(2)} / $${capUsd})`,
        );
      }
      const settings = await getModelSettings();
      const model = modelFor(kind, settings);
      const fallback = fallbackModelOf(settings);
      try {
        return await run(model, opts);
      } catch (e) {
        // 고른 모델이 사라졌거나(404) 도구·인자를 지원하지 않으면(400) 기본 모델로 한 번 다시 부른다.
        // 운영진이 정한 기본 모델이 사라졌으면(404) `claude-opus-5-5`로 다시 부른다. 400은 기본 모델이면 그대로 던진다.
        // 다시 부르기는 처음부터 다시 하므로, pause_turn으로 이미 청구된 턴(웹 검색 포함)이 한 번 더 청구된다.
        const notFound = e instanceof Anthropic.NotFoundError;
        const next =
          model !== fallback && (notFound || e instanceof Anthropic.BadRequestError)
            ? fallback
            : notFound && model !== DEFAULT_MODEL
              ? DEFAULT_MODEL
              : null;
        if (!next) throw e;
        console.error('Claude 모델 대체', { kind, model, error: (e as Error).name });
        return run(next, opts);
      }
    },
  };

  async function run<T>(
    model: string,
    { kind, system, prompt, schema, effort, tools, images }: StructuredOpts<T>,
  ): Promise<T> {
    const info = await getModelInfo?.(model);
    const sentEffort = info ? clampEffort(effort, info.efforts) : effort;

    // create + 직접 파싱: parse()는 서버 도구 중간 text 블록까지 JSON으로 읽으려 해 실패한다.
    const { schema: jsonSchema } = zodOutputFormat(schema);
    const content: Anthropic.Beta.BetaMessageParam['content'] = images?.length
      ? [
          ...images.map((i) => ({
            type: 'image' as const,
            source: { type: 'base64' as const, media_type: i.mediaType, data: i.data },
          })),
          { type: 'text' as const, text: prompt },
        ]
      : prompt;
    const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content }];
    const used = { inputTokens: 0, outputTokens: 0, webSearches: 0, costUsd: 0 };
    let response: Anthropic.Beta.BetaMessage | undefined;
    let turns = 0;

    try {
      for (; turns <= MAX_CONTINUATIONS; ) {
        response = await anthropic.beta.messages.create({
          model,
          max_tokens: 16000,
          system,
          messages,
          tools: tools as Anthropic.Beta.BetaToolUnion[] | undefined,
          // 자격 모델(adaptive 지원)은 모두 받는다. 생략하면 Opus 4.6~4.8·Sonnet 4.6은 thinking 없이 돈다.
          thinking: { type: 'adaptive' },
          output_config: {
            format: { type: 'json_schema', schema: jsonSchema },
            effort: sentEffort as Effort,
          },
          ...(FALLBACK_MODELS.includes(model)
            ? { fallbacks: 'default' as const, betas: [FALLBACK_BETA] }
            : {}),
        });
        turns++;
        const turn = {
          inputTokens: response.usage.input_tokens,
          outputTokens: response.usage.output_tokens,
          webSearches: response.usage.server_tool_use?.web_search_requests ?? 0,
        };
        used.inputTokens += turn.inputTokens;
        used.outputTokens += turn.outputTokens;
        used.webSearches += turn.webSearches;
        used.costUsd += costUsd(model, turn);
        if (response.stop_reason !== 'pause_turn') break;
        messages.push({ role: 'assistant', content: response.content });
      }
    } finally {
      // 도중에 오류가 나도 이미 청구된 턴은 한도에 반영한다. 기록 실패가 결과나 원래 오류를 가리지 않게 한다.
      if (turns > 0) {
        try {
          await recordUsage({
            at: new Date().toISOString(),
            kind,
            model,
            ...used,
          });
        } catch (e) {
          console.error('Claude 사용량 기록 실패', { kind, model, ...used }, e);
        }
      }
    }

    if (!response) throw new ClaudeFormatError('Claude 응답이 없습니다');
    if (response.stop_reason === 'refusal')
      throw new ClaudeRefusalError('Claude가 요청을 거부했습니다');
    if (response.stop_reason === 'pause_turn') {
      throw new ClaudeContinuationLimitError(
        `이어 요청 ${MAX_CONTINUATIONS}회를 넘어도 응답이 끝나지 않았습니다`,
      );
    }
    const last = response.content.findLast((b) => b.type === 'text');
    try {
      return schema.parse(JSON.parse(last?.type === 'text' ? last.text : ''));
    } catch (cause) {
      const why = response.stop_reason === 'max_tokens' ? ' (max_tokens에서 잘림)' : '';
      throw new ClaudeFormatError(`Claude 응답이 스키마와 맞지 않습니다${why}`, { cause });
    }
  }
}

export function createAnthropic() {
  return new Anthropic({ apiKey: serverEnv().ANTHROPIC_API_KEY });
}
