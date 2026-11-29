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
export class ClaudeContinuationLimitError extends Error {}

export interface ClaudeCaller {
  structured<T>(opts: {
    kind: UsageKind;
    system: string;
    prompt: string;
    schema: z.ZodType<T>;
    effort: 'medium' | 'high';
    tools?: Anthropic.Messages.ToolUnion[];
    /** 사용자 메시지의 글 앞에 붙일 이미지(base64). */
    images?: { mediaType: 'image/jpeg'; data: string }[];
  }): Promise<T>;
}

type Deps = {
  anthropic: Anthropic;
  recordUsage(log: Omit<UsageLog, 'id'>): Promise<void>;
  getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }>;
};

export function createClaudeCaller({ anthropic, recordUsage, getSpentAndCap }: Deps): ClaudeCaller {
  return {
    async structured({ kind, system, prompt, schema, effort, tools, images }) {
      const { spentUsd, capUsd } = await getSpentAndCap();
      if (!canRun(kind, spentUsd, capUsd)) {
        throw new BudgetExceededError(
          `월 한도를 넘었습니다 (${kind}: $${spentUsd.toFixed(2)} / $${capUsd})`,
        );
      }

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
      const used = { inputTokens: 0, outputTokens: 0, webSearches: 0 };
      let response: Anthropic.Beta.BetaMessage | undefined;
      let turns = 0;

      try {
        for (; turns <= MAX_CONTINUATIONS; ) {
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
          turns++;
          used.inputTokens += response.usage.input_tokens;
          used.outputTokens += response.usage.output_tokens;
          used.webSearches += response.usage.server_tool_use?.web_search_requests ?? 0;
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
              ...used,
              costUsd: costUsd(used),
            });
          } catch (e) {
            console.error('Claude 사용량 기록 실패', { kind, ...used }, e);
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
    },
  };
}

export function createAnthropic() {
  return new Anthropic({ apiKey: serverEnv().ANTHROPIC_API_KEY });
}
