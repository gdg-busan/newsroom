import type { Firestore } from 'firebase-admin/firestore';
import type { z } from 'zod';
import {
  type SurveyOverview,
  type SurveyThemes,
  stripContacts,
  surveyOverviewSchema,
  surveySchema,
  surveyThemesSchema,
} from '@/entities/survey';
import type { ClaudeCaller } from '@/shared/lib/claude/client.server';
import { OVERVIEW_SYSTEM, THEMES_SYSTEM } from '../model/prompts';

export class SurveyNotFoundError extends Error {
  name = 'SurveyNotFoundError';
}

type Deps = { db: Firestore; caller: ClaudeCaller };

const clean = (s: string) => stripContacts(s).trim();

export async function buildThemes({ db, caller }: Deps, eventId: string): Promise<SurveyThemes> {
  const ref = db.doc(`surveys/${eventId}`);
  const snap = await ref.get();
  if (!snap.exists) throw new SurveyNotFoundError();
  const survey = surveySchema.parse({ ...snap.data(), eventId });

  const blocks = survey.columns.flatMap((c, i) => {
    if (c.kind !== 'text') return [];
    const answers = survey.responses.flatMap((r) => {
      const v = r[String(i)];
      return typeof v === 'string' ? [v] : [];
    });
    return answers.length ? [{ header: c.header, category: c.category, answers }] : [];
  });

  let themes: SurveyThemes = { good: [], improve: [], topics: [], insights: [] };
  if (blocks.length) {
    const out = await caller.structured({
      kind: 'survey',
      system: THEMES_SYSTEM,
      prompt: `<answers>\n${JSON.stringify(blocks)}\n</answers>`,
      schema: surveyThemesSchema,
      effort: 'medium',
    });
    const list = (l: SurveyThemes['good']) =>
      l.map((t) => ({ ...t, keyword: clean(t.keyword), summary: clean(t.summary) }));
    themes = {
      good: list(out.good),
      improve: list(out.improve),
      topics: list(out.topics),
      insights: out.insights.map(clean),
    };
  }
  await ref.update({ themes, themesAt: new Date().toISOString() });
  return themes;
}

const overviewAnswer = surveyOverviewSchema.omit({ generatedAt: true });

export async function buildOverview({ db, caller }: Deps): Promise<SurveyOverview> {
  const docs = (await db.collection('surveys').get()).docs;
  const entries = docs.flatMap((d) => {
    const parsed = surveySchema.safeParse({ ...d.data(), eventId: d.id });
    if (!parsed.success) {
      console.error('깨진 설문 문서를 건너뜁니다', d.id);
      return [];
    }
    const t = parsed.data.themes;
    return t ? [{ eventId: d.id, improve: t.improve, topics: t.topics }] : [];
  });
  const ids = new Set(entries.map((e) => e.eventId));

  let out: z.infer<typeof overviewAnswer> = { items: [], topics: [] };
  if (entries.length) {
    out = await caller.structured({
      kind: 'survey',
      system: OVERVIEW_SYSTEM,
      prompt: `<themes>\n${JSON.stringify(entries)}\n</themes>`,
      schema: overviewAnswer,
      effort: 'medium',
    });
  }
  const list = (l: typeof out.items) =>
    l.map((x) => ({
      keyword: clean(x.keyword),
      summary: clean(x.summary),
      eventIds: x.eventIds.filter((id) => ids.has(id)),
    }));
  const overview = {
    items: list(out.items),
    topics: list(out.topics),
    generatedAt: new Date().toISOString(),
  };
  await db.doc('surveyOverview/latest').set(overview);
  return overview;
}
