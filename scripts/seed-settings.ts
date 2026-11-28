// 사용: SEED_ALLOWLIST=a@gdg.dev,b@gdg.dev pnpm exec tsx scripts/seed-settings.ts
import { adminDb } from '@/shared/lib/firebase/admin.server';

const allowlist = (process.env.SEED_ALLOWLIST ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
if (allowlist.length === 0) throw new Error('SEED_ALLOWLIST가 비어 있습니다');

const ref = adminDb().doc('config/settings');
if ((await ref.get()).exists) {
  console.error('config/settings가 이미 있어 덮어쓰지 않습니다');
  process.exit(1);
}
// DEFAULT_BANNED_PHRASES(Task 7), DEFAULT_NEWS_DOMAINS(Task 9)를 해당 Task에서 연결한다.
await ref.create({ allowlist, bannedPhrases: [], newsDomains: [], monthlyCapUsd: 100 });
console.log(`config/settings를 만들었습니다 (운영진 ${allowlist.length}명)`);
