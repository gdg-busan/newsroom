import { seoulMonthKey } from '@/shared/lib/date';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { type ClaudeCaller, createAnthropic, createClaudeCaller } from './client.server';
import { type ClaudeModelSettings, claudeModelSettingsSchema } from './model-choice';
import { modelInfoFromCache } from './models.server';
import type { UsageLog } from './usage';

const DEFAULT_CAP_USD = 100;

export async function recordUsage(log: Omit<UsageLog, 'id'>): Promise<void> {
  await adminDb()
    .collection('usageLogs')
    .add({ ...log, monthKey: seoulMonthKey(log.at) });
}

/** 설정 엔티티를 import하지 않으려고 `config/settings`를 직접 읽는다. */
export async function getSpentAndCap(): Promise<{ spentUsd: number; capUsd: number }> {
  const db = adminDb();
  const monthKey = seoulMonthKey(new Date().toISOString());
  const [settings, logs] = await Promise.all([
    db.doc('config/settings').get(),
    db.collection('usageLogs').where('monthKey', '==', monthKey).get(),
  ]);
  const cap = settings.data()?.monthlyCapUsd;
  const capUsd = typeof cap === 'number' && Number.isFinite(cap) && cap > 0 ? cap : DEFAULT_CAP_USD;
  const spentUsd = logs.docs.reduce((sum, d) => sum + (Number(d.data().costUsd) || 0), 0);
  return { spentUsd, capUsd };
}

/** `config/settings.claudeModels`. 없거나 깨졌으면 기본값으로 읽는다. */
export async function getModelSettings(): Promise<ClaudeModelSettings> {
  const settings = await adminDb().doc('config/settings').get();
  return claudeModelSettingsSchema.parse(settings.data()?.claudeModels);
}

export function defaultClaudeCaller(): ClaudeCaller {
  return createClaudeCaller({
    anthropic: createAnthropic(),
    recordUsage,
    getSpentAndCap,
    getModelSettings,
    getModelInfo: (model) => modelInfoFromCache(adminDb(), model),
  });
}
