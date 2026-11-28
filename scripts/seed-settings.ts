// 사용: SEED_ALLOWLIST=a@gdg.dev,b@gdg.dev pnpm exec tsx scripts/seed-settings.ts

import { DEFAULT_BANNED_PHRASES } from '@/entities/post';
import { DEFAULT_NEWS_DOMAINS } from '@/features/collect-news/api/collect-news.server';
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
await ref.create({
  allowlist,
  bannedPhrases: DEFAULT_BANNED_PHRASES,
  newsDomains: DEFAULT_NEWS_DOMAINS,
  monthlyCapUsd: 100,
});
console.log(`config/settings를 만들었습니다 (운영진 ${allowlist.length}명)`);
