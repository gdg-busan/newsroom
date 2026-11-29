import type { PublicFieldKey } from '@/entities/event';
import {
  generatedContentSchema,
  type Post,
  type PostContent,
  type RevisionScope,
  runChecks,
} from '@/entities/post';
import type { StyleSample } from '@/entities/style-sample';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { mergeRevision } from '../model/merge-revision';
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
  };
  styleSamples: StyleSample[];
  bannedPhrases: string[];
};

/**
 * 범위만 고쳐 합친 뒤 검사한다. 문제가 남으면 그 목록을 넣어 한 번 더 고친다.
 * 합치기는 항상 원래 글(`post.content`)에 하므로 Claude가 범위 밖을 바꿔도 저장되지 않는다.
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
  const ask = async (prompt: string) =>
    mergeRevision(
      current,
      await caller.structured({
        kind: 'revise',
        system,
        prompt,
        schema: generatedContentSchema,
        effort: 'high',
      }),
      scope,
    );
  const check = (c: PostContent) =>
    runChecks(c, {
      info: material.info,
      sources: material.sources,
      operatorMemo: post.operatorMemo,
      material: material.material,
      memo: material.memo,
      bannedPhrases,
    });

  let content = await ask(revisePrompt({ ...base, current }));
  let issues = check(content);
  if (issues.length) {
    content = await ask(fixPrompt({ ...base, current }, content, issues));
    issues = check(content);
  }
  return { content, issues };
}
