import { z } from 'zod';
import {
  allowedLayouts,
  assemblePhotoContent,
  fixDisallowedLayouts,
  generatedContentSchema,
  generatedPhotoContentSchema,
  type PostContent,
  runChecks,
} from '@/entities/post';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import {
  draftPrompt,
  type PromptInput,
  reviewPrompt,
  rewritePrompt,
  splitPhotoCards,
  systemPrompt,
} from '../model/prompts';

/** `maxEmoji`는 캡션 이모지 한도다(`captionMaxEmoji`). 없으면 3. */
export type GenerateInput = PromptInput & { maxEmoji?: number };

const reviewSchema = z.object({
  problems: z.array(z.object({ quote: z.string(), problem: z.string(), fix: z.string() })),
});

/**
 * 초안 → 자체 검토 → 다시 쓰기 → 검사. 검사에 걸리면 한 번 더 다시 쓰고 남은 문제는 issues로 돌려준다.
 * 사진(`input.photos`)이 있으면 Claude는 사진 글 형식(표지·사진 대체 텍스트·마무리)으로 쓰고,
 * 사진 카드는 고른 순서와 묶음(`input.photoCards`)대로 매번 조립해 검사한다.
 */
export async function generatePost(
  caller: ClaudeCaller,
  input: GenerateInput,
): Promise<{ content: PostContent; issues: string[]; layoutFixes?: number[] }> {
  const system = systemPrompt(input);
  const kind = input.kind === 'news' ? 'news' : 'eventPost';
  const images = input.photos?.length
    ? input.photos.map((p) => ({ mediaType: 'image/jpeg' as const, data: p.jpegBase64 }))
    : undefined;
  const ask = <T>(prompt: string, schema: z.ZodType<T>) =>
    caller.structured({ kind, system, prompt, schema, effort: 'high', images });
  const check = (c: PostContent) =>
    runChecks(c, {
      info: input.info,
      sources: input.sources,
      operatorMemo: input.operatorMemo,
      material: input.material,
      memo: input.memo,
      allowedUrls: input.allowedUrls,
      bannedPhrases: input.bannedPhrases,
      maxEmoji: input.maxEmoji,
    });
  // 사진 글은 Claude가 쓴 형식(초안)으로 주고받고, 검사와 결과는 조립한 글로 한다.
  const write = async <D>(schema: z.ZodType<D>, assemble: (d: D) => PostContent) => {
    const draft = await ask(draftPrompt(input), schema);
    const { problems } = await ask(reviewPrompt(input, draft), reviewSchema);
    let written = await ask(
      rewritePrompt(
        input,
        draft,
        problems.map((p) => `「${p.quote}」: ${p.problem} → ${p.fix}`),
      ),
      schema,
    );
    let issues = check(assemble(written));
    if (issues.length) {
      written = await ask(rewritePrompt(input, written, issues), schema);
      issues = check(assemble(written));
    }
    return { content: assemble(written), issues };
  };

  const photos = input.photos?.map((p) => p.ref) ?? [];
  if (photos.length) {
    const cards = splitPhotoCards(photos, input.photoCards);
    return write(generatedPhotoContentSchema, (d) => assemblePhotoContent(d, cards));
  }
  // 쓸 수 없는 틀은 다시 쓰지 않고 본문 틀로 바꾼다. 승인을 막지 않도록 issues에는 넣지 않는다(명세 §5.4).
  const written = await write(generatedContentSchema, (d) => d);
  const { content, fixed } = fixDisallowedLayouts(
    written.content,
    allowedLayouts(input.kind, input.stage),
  );
  return { ...written, content, ...(fixed.length > 0 && { layoutFixes: fixed }) };
}
