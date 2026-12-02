import { z } from 'zod';
import type { PublicFieldKey } from '@/entities/event';
import {
  assemblePhotoContent,
  generatedPhotoContentSchema,
  type Post,
  type PostContent,
  type RevisionScope,
  runChecks,
  toPhotoDraft,
} from '@/entities/post';
import type { StyleSample } from '@/entities/style-sample';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { mergeRevision, revisionSchemaFor } from '../model/merge-revision';
import { fixPrompt, revisePrompt, systemPrompt } from '../model/prompts';

export type ReviseInput = {
  post: Post;
  scope: RevisionScope;
  instruction: string;
  /** 검사와 프롬프트에 쓰는 재료. `Post.checkContext`와 같은 모양이다. */
  material: {
    info: Partial<Record<PublicFieldKey, string>>;
    sources: string[];
    material: string;
    memo?: string;
    allowedUrls?: string[];
    maxEmoji?: number;
  };
  styleSamples: StyleSample[];
  bannedPhrases: string[];
};

/**
 * 범위만 고쳐 합친 뒤 검사한다. 문제가 남으면 그 목록을 넣어 한 번 더 고친다.
 * 합치기는 항상 원래 글(`post.content`)에 하므로 Claude가 범위 밖을 바꿔도 저장되지 않는다.
 * 사진 글의 전체 수정은 생성과 같은 사진 글 형식(`toPhotoDraft`)으로 주고받고, 받은 결과를 원래 사진 순서로
 * 다시 조립한다. 그래서 사진과 위치는 바뀌지 않고 사진 카드는 대체 텍스트만 바뀐다.
 */
export async function revisePost(
  caller: ClaudeCaller,
  { post, scope, instruction, material, styleSamples, bannedPhrases }: ReviseInput,
): Promise<{ content: PostContent; issues: string[] }> {
  const current = post.content;
  if (!current) throw new Error('고칠 내용이 없는 글입니다');
  const base = {
    kind: post.kind,
    scope,
    instruction,
    info: material.info,
    sources: material.sources,
    material: material.material,
    operatorMemo: post.operatorMemo,
    styleSamples,
    bannedPhrases,
  };
  const system = systemPrompt(base);
  const draft = scope.kind === 'all' ? toPhotoDraft(current) : null;
  // 대체 텍스트·설명은 사진 카드마다 하나다. 여러 장 카드는 원래 묶음 그대로 다시 조립한다.
  const cards = current.instagram.slides.flatMap((s) =>
    s.photo ? [[s.photo, ...(s.extraPhotos ?? [])]] : [],
  );
  const photoSchema = generatedPhotoContentSchema.extend({
    photoAlts: z.array(z.string().min(1)).length(cards.length),
    photoCaptions: z.array(z.string()).length(cards.length),
  });
  const structured = <T>(prompt: string, schema: z.ZodType<T>) =>
    caller.structured({ kind: 'revise', system, prompt, schema, effort: 'high' });
  const ask = async (prompt: string) =>
    mergeRevision(
      current,
      draft
        ? assemblePhotoContent(await structured(prompt, photoSchema), cards)
        : await structured(prompt, revisionSchemaFor(current)),
      scope,
    );
  /** Claude에 보여 줄 형식. 사진 글의 전체 수정은 사진 글 형식이다. */
  const shown = (c: PostContent) => (draft ? (toPhotoDraft(c) ?? c) : c);
  const check = (c: PostContent) =>
    runChecks(c, {
      info: material.info,
      sources: material.sources,
      operatorMemo: post.operatorMemo,
      material: material.material,
      memo: material.memo,
      allowedUrls: material.allowedUrls,
      bannedPhrases,
      maxEmoji: material.maxEmoji,
    });

  let content = await ask(revisePrompt({ ...base, current: shown(current) }));
  let issues = check(content);
  if (issues.length) {
    content = await ask(fixPrompt({ ...base, current: shown(current) }, shown(content), issues));
    issues = check(content);
  }
  return { content, issues };
}
