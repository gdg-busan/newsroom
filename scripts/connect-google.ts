// 사용: pnpm exec tsx scripts/connect-google.ts [--expect-email contact.gdgbusan@gmail.com] [--emulator]
// `GOOGLE_OAUTH_CLIENT_ID`·`GOOGLE_OAUTH_CLIENT_SECRET`·`FIREBASE_SERVICE_ACCOUNT_JSON`이 필요하다.
// 127.0.0.1의 임의 포트로 승인 결과를 받는다(PKCE S256, state). 출력된 주소를 브라우저에서 GDG 계정으로 연다.
// `FIRESTORE_EMULATOR_HOST`가 있으면 `--emulator` 없이는 중단한다.

import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { parseArgs } from 'node:util';
import { firebaseServiceAccountJson, googleOAuthClient } from '@/shared/config/env.server';
import { adminDb } from '@/shared/lib/firebase/admin.server';
import {
  assertGoogleTarget,
  ConnectGoogleError,
  connectGoogle,
} from '@/shared/lib/google/connect.server';
import { GoogleApiError } from '@/shared/lib/google/oauth.server';
import { writeGoogleConnection } from '@/shared/lib/google/tokens.server';

const SCOPE = 'https://www.googleapis.com/auth/calendar.events openid email';

const { values: v } = parseArgs({
  options: {
    'expect-email': { type: 'string', default: 'contact.gdgbusan@gmail.com' },
    emulator: { type: 'boolean', default: false },
  },
});

const server = createServer();
try {
  const client = googleOAuthClient();
  if (!client)
    throw new ConnectGoogleError(
      'GOOGLE_OAUTH_CLIENT_ID와 GOOGLE_OAUTH_CLIENT_SECRET 환경 변수가 필요합니다',
    );
  const expectEmail = v['expect-email'] ?? 'contact.gdgbusan@gmail.com';
  const target = { emulatorHost: process.env.FIRESTORE_EMULATOR_HOST, allowEmulator: v.emulator };
  // 승인하기 전에 막는다. connectGoogle도 다시 확인한다.
  assertGoogleTarget(target);
  const projectId = String(JSON.parse(firebaseServiceAccountJson()).project_id);

  const codeVerifier = randomBytes(32).toString('base64url');
  const state = randomBytes(16).toString('base64url');
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const redirectUri = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const code = new Promise<string>((resolve, reject) => {
    server.on('request', (req, res) => {
      const q = new URL(req.url ?? '/', redirectUri).searchParams;
      // 승인 결과가 아닌 요청(파비콘 등)은 무시한다.
      if (!q.has('state')) return void res.writeHead(404).end();
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('터미널로 돌아가 결과를 확인하세요. 이 창은 닫아도 됩니다.');
      if (q.get('state') !== state) reject(new ConnectGoogleError('state가 맞지 않아 중단합니다'));
      else if (q.get('error'))
        reject(new ConnectGoogleError(`승인되지 않았습니다: ${q.get('error')}`));
      else resolve(q.get('code') ?? '');
    });
  });

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.search = new URLSearchParams({
    client_id: client.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    login_hint: expectEmail,
    state,
    code_challenge: createHash('sha256').update(codeVerifier).digest('base64url'),
    code_challenge_method: 'S256',
  }).toString();
  console.log(`대상 Firebase 프로젝트: ${projectId}`);
  console.log(`브라우저에서 ${expectEmail}로 로그인해 아래 주소를 여세요.\n${authUrl}`);

  const db = adminDb();
  const lines = await connectGoogle(
    { fetch, ...client, now: new Date(), save: (c) => writeGoogleConnection(db, c) },
    { code: await code, redirectUri, codeVerifier, projectId, expectEmail, ...target },
  );
  for (const line of lines) console.log(line);
} catch (e) {
  // 메시지에 토큰이 섞일 수 있어 직접 만든 오류만 메시지를 보이고 나머지는 이름(과 상태)만 보인다.
  console.error(
    '연결 실패:',
    e instanceof ConnectGoogleError
      ? e.message
      : e instanceof GoogleApiError
        ? `${e.name} ${e.status}`
        : e instanceof Error
          ? e.name
          : 'unknown',
  );
  server.close();
  process.exit(1);
}
server.close();
process.exit(0);
