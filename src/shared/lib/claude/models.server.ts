import type Anthropic from '@anthropic-ai/sdk';
import type { Firestore } from 'firebase-admin/firestore';
import { z } from 'zod';
import { EFFORTS, type ModelInfo } from './model-choice';
import { priceOf } from './pricing';
import { USAGE_KINDS, type UsageKind } from './usage';

export type { ModelInfo };

const DOC = 'system/claudeModels';
const MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** 설정 화면을 열 때 부르므로 오래 기다리지 않는다. 넘으면 저장 목록을 쓴다. */
const LIST_TIMEOUT_MS = 8_000;

/** `capabilities`는 키가 늘거나 바뀔 수 있어 경로를 따라가며 `supported === true`만 지원으로 본다. */
export function eligibility(capabilities: unknown): {
  base: boolean;
  image: boolean;
  efforts: string[];
} {
  const on = (...path: string[]) => {
    let o: unknown = capabilities;
    for (const k of path) o = o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : null;
    return !!o && typeof o === 'object' && (o as { supported?: unknown }).supported === true;
  };
  return {
    base: on('structured_outputs') && on('effort') && on('thinking', 'types', 'adaptive'),
    // 행사 글은 후기 사진을 함께 보낸다.
    image: on('image_input'),
    efforts: on('effort') ? EFFORTS.filter((e) => on('effort', e)) : [],
  };
}

const storedModel = z.object({
  id: z.string().min(1),
  displayName: z.string().catch(''),
  createdAt: z.string().catch(''),
  maxInputTokens: z.number().nullable().catch(null),
  maxTokens: z.number().nullable().catch(null),
  eligible: z
    .record(z.string(), z.unknown())
    .catch({})
    .transform(
      (r) =>
        Object.fromEntries(USAGE_KINDS.map((k) => [k, r[k] === true])) as Record<
          UsageKind,
          boolean
        >,
    ),
  efforts: z.array(z.string()).catch([]),
});
type StoredModel = z.infer<typeof storedModel>;
const storedSchema = z.object({
  fetchedAt: z.string(),
  // 깨진 모델 한 건만 건너뛴다.
  models: z
    .array(z.unknown())
    .catch([])
    .transform((ms) => ms.flatMap((m) => storedModel.safeParse(m).data ?? [])),
});

async function readStored(db: Firestore) {
  const snap = await db.doc(DOC).get();
  return storedSchema.safeParse(snap.data()).data ?? null;
}

const toInfo = ({ id, displayName, createdAt, eligible, efforts }: StoredModel): ModelInfo => ({
  id,
  displayName: displayName || id,
  createdAt,
  eligible,
  efforts,
  priceKnown: priceOf(id).known,
});

/**
 * `system/claudeModels`가 24시간보다 오래됐으면 Models API로 새로 받는다. 실패하거나 쓸 수 있는 모델이 하나도 없으면
 * 저장 목록을 `stale`로 준다. 클라이언트는 갱신할 때만 만든다(키가 없어도 저장 목록은 준다).
 */
export async function listModels({
  anthropic,
  db,
  now,
}: {
  anthropic: () => Anthropic;
  db: Firestore;
  now: Date;
}): Promise<{ models: ModelInfo[]; fetchedAt: string | null; stale: boolean }> {
  const stored = await readStored(db);
  if (stored && now.getTime() - Date.parse(stored.fetchedAt) < MAX_AGE_MS) {
    return { models: stored.models.map(toInfo), fetchedAt: stored.fetchedAt, stale: false };
  }
  const keepStored = () => ({
    models: stored?.models.map(toInfo) ?? [],
    fetchedAt: stored?.fetchedAt ?? null,
    stale: true,
  });
  try {
    const models: StoredModel[] = [];
    let received = 0;
    // 자동 페이지 넘김. 기본으로 retired 모델은 오지 않는다. 재시도를 끄면 제한 시간이 페이지당 대기를 묶는다.
    const pages = anthropic().models.list(
      { limit: 1000 },
      { timeout: LIST_TIMEOUT_MS, maxRetries: 0 },
    );
    for await (const m of pages) {
      received++;
      const { base, image, efforts } = eligibility(m.capabilities);
      if (!base) continue;
      models.push({
        id: m.id,
        displayName: m.display_name,
        createdAt: m.created_at,
        maxInputTokens: m.max_input_tokens ?? null,
        maxTokens: m.max_tokens ?? null,
        eligible: Object.fromEntries(
          USAGE_KINDS.map((k) => [k, k !== 'eventPost' || image]),
        ) as Record<UsageKind, boolean>,
        efforts,
      });
    }
    // 빈 목록은 응답 이상으로 보고 믿지 않는다.
    if (!models.length) {
      console.error('Claude 모델 목록에 쓸 수 있는 모델이 없음', { received });
      return keepStored();
    }
    const fetchedAt = now.toISOString();
    await db.doc(DOC).set({ fetchedAt, models });
    return { models: models.map(toInfo), fetchedAt, stale: false };
  } catch (e) {
    console.error('Claude 모델 목록 갱신 실패', { error: (e as Error).name });
    return keepStored();
  }
}

/** 호출기의 `getModelInfo`. 저장 목록만 읽고 갱신하지 않는다. 목록에 없으면 `null`. */
export async function modelInfoFromCache(
  db: Firestore,
  model: string,
): Promise<{ efforts: string[] } | null> {
  const m = (await readStored(db))?.models.find((x) => x.id === model);
  return m ? { efforts: m.efforts } : null;
}
