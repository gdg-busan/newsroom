import { z } from 'zod';
import { generatedContentSchema, type PostContent, runChecks } from '@/entities/post';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import {
  draftPrompt,
  type PromptInput,
  reviewPrompt,
  rewritePrompt,
  systemPrompt,
} from '../model/prompts';

export type GenerateInput = PromptInput;

const reviewSchema = z.object({
  problems: z.array(z.object({ quote: z.string(), problem: z.string(), fix: z.string() })),
});

/** 초안 → 자체 검토 → 다시 쓰기 → 검사. 검사에 걸리면 한 번 더 다시 쓰고 남은 문제는 issues로 돌려준다. */
export async function generatePost(
  caller: ClaudeCaller,
  input: GenerateInput,
): Promise<{ content: PostContent; issues: string[] }> {
  const system = systemPrompt(input);
  const kind = input.kind === 'news' ? 'news' : 'eventPost';
  const ask = <T>(prompt: string, schema: z.ZodType<T>) =>
    caller.structured({ kind, system, prompt, schema, effort: 'high' });
  const check = (c: PostContent) =>
    runChecks(c, {
      info: input.info,
      sources: input.sources,
      operatorMemo: input.operatorMemo,
      material: input.material,
      memo: input.memo,
      bannedPhrases: input.bannedPhrases,
    });

  const draft = await ask(draftPrompt(input), generatedContentSchema);
  const { problems } = await ask(reviewPrompt(input, draft), reviewSchema);
  let content = await ask(
    rewritePrompt(
      input,
      draft,
      problems.map((p) => `「${p.quote}」: ${p.problem} → ${p.fix}`),
    ),
    generatedContentSchema,
  );
  let issues = check(content);
  if (issues.length) {
    content = await ask(rewritePrompt(input, content, issues), generatedContentSchema);
    issues = check(content);
  }
  return { content, issues };
}
