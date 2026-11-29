import { z } from 'zod';

export const SURVEY_CATEGORIES = [
  'overall',
  'content',
  'relevance',
  'usefulness',
  'difficulty',
  'ops',
  'networking',
  'revisit',
  'recommend',
  'good',
  'improve',
  'topics',
  'other',
] as const;
export type SurveyCategory = (typeof SURVEY_CATEGORIES)[number];

export const SURVEY_CATEGORY_LABELS: Record<SurveyCategory, string> = {
  overall: '전반 만족도',
  content: '세션 내용·구성',
  relevance: '주제 적합도',
  usefulness: '도움 정도',
  difficulty: '이해도',
  ops: '운영 세부',
  networking: '네트워킹',
  revisit: '재참여 의향',
  recommend: '추천 의향',
  good: '좋았던 점(주관식)',
  improve: '개선점(주관식)',
  topics: '희망 주제·연사(주관식)',
  other: '기타',
};

export const COLUMN_KINDS = ['scale', 'choice', 'text', 'exclude'] as const;
export type ColumnKind = (typeof COLUMN_KINDS)[number];

export const surveyColumnSchema = z.object({
  header: z.string(),
  kind: z.enum(COLUMN_KINDS),
  category: z.enum(SURVEY_CATEGORIES),
  opsLabel: z.string().optional(),
  scale: z.record(z.string(), z.number()).optional(),
  positiveValues: z.array(z.string()).optional(),
});
export type SurveyColumn = z.infer<typeof surveyColumnSchema>;

export const surveyThemeSchema = z.object({
  keyword: z.string(),
  summary: z.string(),
  count: z.number(),
});
export type SurveyTheme = z.infer<typeof surveyThemeSchema>;

export const surveyThemesSchema = z.object({
  good: z.array(surveyThemeSchema),
  improve: z.array(surveyThemeSchema),
  topics: z.array(surveyThemeSchema),
  insights: z.array(z.string()),
});
export type SurveyThemes = z.infer<typeof surveyThemesSchema>;

/** 경로 `surveys/{eventId}`. 응답 키는 열 번호 문자열이다. 저장 스키마는 느슨하게 둔다. */
export const surveySchema = z.object({
  eventId: z.string(),
  sheetUrl: z.string(),
  sheetTitle: z.string(),
  importedAt: z.string(),
  importedBy: z.string(),
  responseCount: z.number(),
  columns: z.array(surveyColumnSchema),
  responses: z.array(z.record(z.string(), z.union([z.number(), z.string()]))),
  truncated: z.boolean(),
  themes: surveyThemesSchema.nullable(),
  themesAt: z.string().nullable(),
});
export type Survey = z.infer<typeof surveySchema>;

const overviewItemSchema = z.object({
  keyword: z.string(),
  summary: z.string(),
  eventIds: z.array(z.string()),
});

/** 경로 `surveyOverview/latest`. */
export const surveyOverviewSchema = z.object({
  items: z.array(overviewItemSchema),
  topics: z.array(overviewItemSchema),
  generatedAt: z.string(),
});
export type SurveyOverview = z.infer<typeof surveyOverviewSchema>;
