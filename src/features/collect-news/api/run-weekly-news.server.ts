import { addDays, subDays } from 'date-fns';
import { captionMaxEmoji, makePost, type Post, type PostContent } from '@/entities/post';
import type { StyleSample } from '@/entities/style-sample';
import { canRun } from '@/shared/lib/claude';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { seoulDate, seoulDateTimeToIso, seoulWeekRange } from '@/shared/lib/date';
import { shouldSkipNewsWeek } from '../model/skip-week';
import { collectNews, type NewsCandidate } from './collect-news.server';

/** `generate-post`의 `GenerateInput` 중 소식 글이 쓰는 부분. feature끼리 import할 수 없어 구조로 맞춘다. */
export type GenerateNewsInput = {
  kind: 'news';
  stageOrTopic: string;
  material: string;
  info: Record<string, never>;
  sources: string[];
  operatorMemo: string;
  instruction?: string;
  styleSamples: StyleSample[];
  bannedPhrases: string[];
  maxEmoji?: number;
};

export type WeeklyNewsDeps = {
  caller: ClaudeCaller;
  generatePost(
    caller: ClaudeCaller,
    input: GenerateNewsInput,
  ): Promise<{ content: PostContent; issues: string[]; layoutFixes?: number[] }>;
  loadPosts(): Promise<Post[]>;
  loadContext(): Promise<{
    styleSamples: StyleSample[];
    bannedPhrases: string[];
    newsDomains: string[];
  }>;
  getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }>;
  /** 저장한 글 id를 돌려준다(로그용). */
  savePost(post: Omit<Post, 'id'>): Promise<string>;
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

/** 주간 작업이 건너뛰는 기간. 이 기간 안에 만든 소식 글(반려 포함, 실패 제외)이 있으면 새로 만들지 않는다. */
export const NEWS_RECENT_DAYS = 6;

/**
 * 공식 소식 하나를 골라 소식 글 초안을 만든다. 주간 작업은 행사 글이 잡힌 주와 최근 6일 안(서울 날짜)에
 * 소식 글을 만든 경우 건너뛴다. 「새 글」 요청(`onDemand`)은 이 규칙 없이 한 번 돌고 예약 시각은 비워 둔다.
 * 「새 글」의 주제(`topic`)가 있으면 그 주제로 원문을 찾는다.
 */
export async function runWeeklyNews(
  deps: WeeklyNewsDeps,
  now: Date,
  {
    onDemand = false,
    instruction,
    topic,
  }: { onDemand?: boolean; instruction?: string; topic?: string } = {},
): Promise<WeeklyNewsResult> {
  const range = seoulWeekRange(now);
  if (!onDemand) {
    const posts = await deps.loadPosts();
    if (shouldSkipNewsWeek(posts, range)) return 'skipped-event-week';
    const since = seoulDate(subDays(now, NEWS_RECENT_DAYS).toISOString());
    if (
      posts.some(
        (p) => p.kind === 'news' && p.status !== 'failed' && seoulDate(p.createdAt) >= since,
      )
    )
      return 'skipped-already-created';
  }

  const { spentUsd, capUsd } = await deps.getSpentAndCap();
  if (!canRun('news', spentUsd, capUsd)) return 'skipped-budget';

  const monday = new Date(`${range.start}T00:00:00Z`);
  const ctx = await deps.loadContext();
  const { picked } = await collectNews(deps.caller, {
    domains: ctx.newsDomains,
    since: ymd(addDays(monday, -7)),
    ...(topic && { topic }),
  });
  if (!picked) return 'skipped-no-topic';

  const sources = [picked.url];
  const material = materialOf(picked);
  const maxEmoji = captionMaxEmoji(ctx.styleSamples);
  const {
    content,
    issues,
    layoutFixes = [],
  } = await deps.generatePost(deps.caller, {
    kind: 'news',
    // 원문이 여러 기능을 다뤄도 운영진이 적은 주제를 중심으로 쓰게 한다. 사실 근거는 여전히 원문이다.
    stageOrTopic: topic ? `주제: ${topic}\n원문 제목: ${picked.title}` : picked.title,
    material,
    info: {},
    sources,
    operatorMemo: '',
    instruction,
    styleSamples: ctx.styleSamples,
    bannedPhrases: ctx.bannedPhrases,
    maxEmoji,
  });
  const { id: _id, ...post } = makePost({
    kind: 'news',
    eventId: null,
    stage: null,
    status: 'draft',
    sources,
    content,
    issues,
    checkContext: { info: {}, sources, material, maxEmoji },
    scheduledAt: onDemand
      ? null
      : new Date(seoulDateTimeToIso(ymd(addDays(monday, 3)), '12:00')).toISOString(),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  });
  const id = await deps.savePost(post);
  // 생성 경로(`run-generation.server.ts`)와 같은 로그. 승인을 막지 않으므로 issues에 넣지 않는다.
  for (const i of layoutFixes) console.info(`카드 틀을 본문으로 바꿨습니다: ${id} 카드 ${i + 1}`);
  return 'created';
}
