import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { z } from 'zod';
import { serverEnv } from '@/shared/config/env.server';
import { canRun } from './budget';
import { costUsd, type UsageKind, type UsageLog } from './usage';

const MODEL = 'claude-opus-5-5';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';
const MAX_CONTINUATIONS = 5;

export class ClaudeRefusalError extends Error {}
export class ClaudeFormatError extends Error {}
export class BudgetExceededError extends Error {}

export interface ClaudeCaller {
  structured<T>(opts: {
    kind: UsageKind;
    system: string;
    prompt: string;
    schema: z.ZodType<T>;
    effort: 'medium' | 'high';
    tools?: Anthropic.Messages.ToolUnion[];
  }): Promise<T>;
}

type Deps = {
  anthropic: Anthropic;
  recordUsage(log: Omit<UsageLog, 'id'>): Promise<void>;
  getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }>;
};

export function createClaudeCaller({ anthropic, recordUsage, getSpentAndCap }: Deps): ClaudeCaller {
  return {
    async structured({ kind, system, prompt, schema, effort, tools }) {
      const { spentUsd, capUsd } = await getSpentAndCap();
      if (!canRun(kind, spentUsd, capUsd)) {
        throw new BudgetExceededError(
          `월 한도를 넘었습니다 (${kind}: $${spentUsd.toFixed(2)} / $${capUsd})`,
        );
      }

      // create + 직접 파싱: parse()는 서버 도구 중간 text 블록까지 JSON으로 읽으려 해 실패한다.
      const { schema: jsonSchema } = zodOutputFormat(schema);
      const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: prompt }];
      const used = { inputTokens: 0, outputTokens: 0, webSearches: 0 };
      let response: Anthropic.Beta.BetaMessage;

      for (let turn = 0; ; turn++) {
        response = await anthropic.beta.messages.create({
          model: MODEL,
          max_tokens: 16000,
          system,
          messages,
          tools: tools as Anthropic.Beta.BetaToolUnion[] | undefined,
          output_config: { format: { type: 'json_schema', schema: jsonSchema }, effort },
          fallbacks: 'default',
          betas: [FALLBACK_BETA],
        });
        used.inputTokens += response.usage.input_tokens;
        used.outputTokens += response.usage.output_tokens;
        used.webSearches += response.usage.server_tool_use?.web_search_requests ?? 0;
        if (response.stop_reason !== 'pause_turn' || turn >= MAX_CONTINUATIONS) break;
        messages.push({ role: 'assistant', content: response.content });
      }

      await recordUsage({ at: new Date().toISOString(), kind, ...used, costUsd: costUsd(used) });

      if (response.stop_reason === 'refusal')
        throw new ClaudeRefusalError('Claude가 요청을 거부했습니다');
      const last = response.content.findLast((b) => b.type === 'text');
      try {
        return schema.parse(JSON.parse(last?.type === 'text' ? last.text : ''));
      } catch (cause) {
        throw new ClaudeFormatError('Claude 응답이 스키마와 맞지 않습니다', { cause });
      }
    },
  };
}

export function createAnthropic() {
  return new Anthropic({ apiKey: serverEnv().ANTHROPIC_API_KEY });
}
