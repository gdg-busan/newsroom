// 사용: pnpm exec tsx scripts/connect-meta.ts --instagram-token-file ig.txt --instagram-account-id 1784… --threads-token-file th.txt
// 토큰은 명령줄 값이 아니라 파일로 받는다. 하나만 넣어도 된다. `FIREBASE_SERVICE_ACCOUNT_JSON`이 필요하다.
// 쓰려는 프로젝트를 먼저 출력하고, `FIRESTORE_EMULATOR_HOST`가 있으면 `--emulator` 없이는 중단한다.

import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { firebaseServiceAccountJson } from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import { ConnectMetaError, connectMeta } from '@/shared/lib/meta/connect.server';
import { MetaGraphError } from '@/shared/lib/meta/graph.server';
import { writeMetaAccount } from '@/shared/lib/meta/tokens.server';

const { values: v } = parseArgs({
  options: {
    'instagram-token-file': { type: 'string' },
    'instagram-account-id': { type: 'string' },
    'threads-token-file': { type: 'string' },
    'expect-username': { type: 'string', default: 'gdg_busan' },
    emulator: { type: 'boolean', default: false },
  },
});

try {
  const igFile = v['instagram-token-file'];
  const igId = v['instagram-account-id'];
  const thFile = v['threads-token-file'];
  if (!igFile && !thFile) throw new ConnectMetaError('토큰 파일을 하나 이상 넣어 주세요');
  if (!!igFile !== !!igId)
    throw new ConnectMetaError(
      '--instagram-token-file과 --instagram-account-id를 함께 넣어 주세요',
    );
  const read = (path: string) => readFileSync(path, 'utf8').trim();
  const db = adminDb();
  const lines = await connectMeta(
    {
      fetch,
      now: new Date(),
      save: (platform, account) => writeMetaAccount(db, platform, account),
    },
    {
      projectId: String(JSON.parse(firebaseServiceAccountJson()).project_id),
      emulatorHost: process.env.FIRESTORE_EMULATOR_HOST,
      allowEmulator: v.emulator,
      expectUsername: v['expect-username'] ?? 'gdg_busan',
      ...(igFile && igId && { instagram: { token: read(igFile), accountId: igId } }),
      ...(thFile && { threads: { token: read(thFile) } }),
    },
  );
  for (const line of lines) console.log(line);
} catch (e) {
  // 메시지에 토큰이 섞일 수 있어 직접 만든 오류만 메시지를 보이고 나머지는 이름(과 Graph 상태)만 보인다.
  console.error(
    '연결 실패:',
    e instanceof ConnectMetaError
      ? e.message
      : e instanceof MetaGraphError
        ? `${e.name} ${e.status} ${e.code ?? ''}`.trim()
        : e instanceof Error
          ? e.name
          : 'unknown',
  );
  process.exit(1);
}
process.exit(0);
