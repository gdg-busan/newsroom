import { addDays } from 'date-fns';
import { makePost, type Post, type PostContent } from '@/entities/post';
import type { StyleSample } from '@/entities/style-sample';
import { canRun } from '@/shared/lib/claude';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { seoulDateTimeToIso, seoulWeekRange } from '@/shared/lib/date';
import { inWeek, shouldSkipNewsWeek } from '../model/skip-week';
import { collectNews, type NewsCandidate } from './collect-news.server';

/** `generate-post`의 `GenerateInput` 중 소식 글이 쓰는 부분. feature끼리 import할 수 없어 구조로 맞춘다. */
export type GenerateNewsInput = {
  kind: 'news';
  stageOrTopic: string;
  material: string;
  info: Record<string, never>;
  sources: string[];
  operatorMemo: string;
  styleSamples: StyleSample[];
  bannedPhrases: string[];
};

export type WeeklyNewsDeps = {
  caller: ClaudeCaller;
  generatePost(
    caller: ClaudeCaller,
    input: GenerateNewsInput,
  ): Promise<{ content: PostContent; issues: string[] }>;
  loadPosts(): Promise<Post[]>;
  loadContext(): Promise<{
    styleSamples: StyleSample[];
    bannedPhrases: string[];
    newsDomains: string[];
  }>;
  getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }>;
  savePost(post: Omit<Post, 'id'>): Promise<void>;
};

export type WeeklyNewsResult =
  | 'skipped-event-week'
  | 'skipped-already-created'
  | 'skipped-budget'
  | 'skipped-no-topic'
  | 'created';

const materialOf = (c: NewsCandidate) =>
  [
    `제목: ${c.title}`,
    `원문: ${c.url}`,
    `발행일: ${c.publishedAt}`,
    `무엇이 바뀌었나: ${c.whatChanged}`,
    `왜 중요한가: ${c.whyItMatters}`,
    `이번 주에 해볼 것: ${c.tryThisWeek}`,
  ].join('\n');

const ymd = (d: Date) => d.toISOString().slice(0, 10);

/** 행사 글이 없는 주에 공식 소식 하나를 골라 소식 글 초안을 만든다. 같은 주에 두 번 만들지 않는다(반려된 글은 세지 않아 다시 고를 수 있다). */
export async function runWeeklyNews(deps: WeeklyNewsDeps, now: Date): Promise<WeeklyNewsResult> {
  const range = seoulWeekRange(now);
  const posts = await deps.loadPosts();
  if (shouldSkipNewsWeek(posts, range)) return 'skipped-event-week';
  if (posts.some((p) => p.kind === 'news' && p.status !== 'rejected' && inWeek(p, range)))
    return 'skipped-already-created';

  const { spentUsd, capUsd } = await deps.getSpentAndCap();
  if (!canRun('news', spentUsd, capUsd)) return 'skipped-budget';

  const monday = new Date(`${range.start}T00:00:00Z`);
  const ctx = await deps.loadContext();
  const { picked } = await collectNews(deps.caller, {
    domains: ctx.newsDomains,
    since: ymd(addDays(monday, -7)),
  });
  if (!picked) return 'skipped-no-topic';

  const sources = [picked.url];
  const material = materialOf(picked);
  const { content, issues } = await deps.generatePost(deps.caller, {
    kind: 'news',
    stageOrTopic: picked.title,
    material,
    info: {},
    sources,
    operatorMemo: '',
    styleSamples: ctx.styleSamples,
    bannedPhrases: ctx.bannedPhrases,
  });
  const { id: _id, ...post } = makePost({
    kind: 'news',
    eventId: null,
    stage: null,
    status: 'draft',
    sources,
    content,
    issues,
    checkContext: { info: {}, sources, material },
    scheduledAt: new Date(seoulDateTimeToIso(ymd(addDays(monday, 3)), '12:00')).toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  });
  await deps.savePost(post);
  return 'created';
}
