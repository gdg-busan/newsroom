// 사용: pnpm exec tsx scripts/connect-meta.ts --instagram-token-file ig.txt --instagram-account-id 1784… --threads-token-file th.txt
// 토큰은 명령줄 값이 아니라 파일로 받는다. 하나만 넣어도 된다. `FIREBASE_SERVICE_ACCOUNT_JSON`이 필요하다.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { connectMeta } from '@/shared/lib/meta/connect.server';
import { writeMetaAccount } from '@/shared/lib/meta/tokens.server';

const { values: v } = parseArgs({
  options: {
    'instagram-token-file': { type: 'string' },
    'instagram-account-id': { type: 'string' },
    'threads-token-file': { type: 'string' },
    'expect-username': { type: 'string', default: 'gdg_busan' },
  },
});

try {
  const igFile = v['instagram-token-file'];
  const igId = v['instagram-account-id'];
  const thFile = v['threads-token-file'];
  if (!igFile && !thFile) throw new Error('토큰 파일을 하나 이상 넣어 주세요');
  if (!!igFile !== !!igId)
    throw new Error('--instagram-token-file과 --instagram-account-id를 함께 넣어 주세요');
  const read = (path: string) => readFileSync(path, 'utf8').trim();
  const db = adminDb();
  const lines = await connectMeta(
    {
      fetch,
      now: new Date(),
      save: (platform, account) => writeMetaAccount(db, platform, account),
    },
    {
      expectUsername: v['expect-username'] ?? 'gdg_busan',
      ...(igFile && igId && { instagram: { token: read(igFile), accountId: igId } }),
      ...(thFile && { threads: { token: read(thFile) } }),
    },
  );
  for (const line of lines) console.log(line);
} catch (e) {
  console.error('연결 실패:', e instanceof Error ? e.message : 'unknown');
  process.exit(1);
}
process.exit(0);
