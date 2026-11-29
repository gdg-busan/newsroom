import {
  arrayRemove,
  arrayUnion,
  deleteField,
  doc,
  getDoc,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import { type AutoSchedule, DEFAULT_AUTO_SCHEDULE } from '../model/auto-schedule';
import { LIMIT_BOUNDS, type LimitKey, type Limits } from '../model/limits';
import { type Settings, settingsSchema } from '../model/schema';

const EMPTY = { allowlist: [], bannedPhrases: [], newsDomains: [] };
const ref = () => doc(getDb(), 'config', 'settings');

/** 문서가 없으면 빈 목록의 기본값. */
export async function getSettings(): Promise<Settings> {
  const snap = await getDoc(ref());
  return settingsSchema.parse(snap.exists() ? snap.data() : EMPTY);
}

export function subscribeSettings(onData: (s: Settings) => void, onError: (e: Error) => void) {
  return onSnapshot(
    ref(),
    (snap) => {
      try {
        onData(settingsSchema.parse(snap.exists() ? snap.data() : EMPTY));
      } catch (e) {
        onError(e as Error);
      }
    },
    onError,
  );
}

/** 한 섹션의 필드만 병합한다. 다른 운영진이 다른 섹션을 고쳐도 덮어쓰지 않는다. */
export function saveSettingsSection(
  patch: Partial<Pick<Settings, 'bannedPhrases' | 'newsDomains' | 'monthlyCapUsd'>>,
) {
  return setDoc(ref(), patch, { merge: true });
}

/** Claude 모델. `claudeModels` 필드를 통째로 바꿔 「기본 모델 따름」으로 돌린 작업 종류의 저장값을 지운다. */
export function saveClaudeModels(claudeModels: Settings['claudeModels']) {
  return setDoc(ref(), { claudeModels }, { mergeFields: ['claudeModels'] });
}

/** 입력 제한. 값이 없는 항목은 저장된 값을 지워 기본값으로 돌린다. */
export function saveLimits(values: Partial<Limits>) {
  const limits = Object.fromEntries(
    (Object.keys(LIMIT_BOUNDS) as LimitKey[]).map((k) => [k, values[k] ?? deleteField()]),
  );
  return setDoc(ref(), { limits }, { merge: true });
}

/** 자동 일정. 넘기지 않은 항목은 저장값을 지워 기본값을 따르게 한다. */
export function saveAutoSchedule(values: Partial<AutoSchedule>) {
  const autoSchedule = Object.fromEntries(
    (Object.keys(DEFAULT_AUTO_SCHEDULE) as (keyof AutoSchedule)[]).map((k) => [
      k,
      values[k] ?? deleteField(),
    ]),
  );
  return setDoc(ref(), { autoSchedule }, { merge: true });
}

/** 배열 연산이라 동시에 추가·삭제해도 서로의 변경을 잃지 않는다. */
export function addToAllowlist(emails: string[]) {
  return setDoc(ref(), { allowlist: arrayUnion(...emails) }, { merge: true });
}

export function removeFromAllowlist(email: string) {
  return setDoc(ref(), { allowlist: arrayRemove(email) }, { merge: true });
}
