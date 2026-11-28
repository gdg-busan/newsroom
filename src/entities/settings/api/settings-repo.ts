import { doc, getDoc } from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import { type Settings, settingsSchema } from '../model/schema';

/** 문서가 없으면 빈 목록의 기본값. */
export async function getSettings(): Promise<Settings> {
  const snap = await getDoc(doc(getDb(), 'config', 'settings'));
  return settingsSchema.parse(
    snap.exists() ? snap.data() : { allowlist: [], bannedPhrases: [], newsDomains: [] },
  );
}
