import { META_PLATFORMS, type MetaPlatform } from './model';
import { fetchMetaAccount, type MetaAccount, TOKEN_LIFETIME_MS } from './tokens.server';

type Input = {
  expectUsername: string;
  /** 쓰려는 Firebase 프로젝트. 출력 첫 줄에 보인다. */
  projectId: string;
  /** `FIRESTORE_EMULATOR_HOST` 값. 있으면 `allowEmulator` 없이는 저장하지 않는다. */
  emulatorHost?: string;
  allowEmulator?: boolean;
  instagram?: { token: string; accountId: string };
  threads?: { token: string };
};

/** 메시지에 비밀이 없어 그대로 출력해도 되는 오류. */
export class ConnectMetaError extends Error {}

type Deps = {
  fetch: typeof globalThis.fetch;
  now: Date;
  save: (platform: MetaPlatform, account: MetaAccount) => Promise<void>;
};

/**
 * 개발 담당이 토큰을 한 번 넣을 때 쓴다(`scripts/connect-meta.ts`). 모든 계정이 기대한 username인지
 * 먼저 확인하고, 하나라도 다르면 아무것도 저장하지 않는다. 돌려주는 줄에는 토큰을 담지 않는다.
 */
export async function connectMeta({ fetch, now, save }: Deps, input: Input): Promise<string[]> {
  if (input.emulatorHost && !input.allowEmulator)
    throw new ConnectMetaError(
      `FIRESTORE_EMULATOR_HOST(${input.emulatorHost})가 설정돼 있어 중단합니다. 에뮬레이터에 쓰려면 --emulator를 넣으세요`,
    );
  const expected = input.expectUsername.toLowerCase();
  const checked: { platform: MetaPlatform; account: MetaAccount }[] = [];
  for (const platform of META_PLATFORMS) {
    const entry = input[platform];
    if (!entry) continue;
    const token = entry.token.trim();
    const accountId = 'accountId' in entry ? entry.accountId.trim() : undefined;
    const me = await fetchMetaAccount(
      accountId ? { platform: 'instagram', accountId } : { platform: 'threads' },
      token,
      fetch,
    );
    if (accountId && me.userId !== accountId)
      throw new ConnectMetaError(`${platform}: 입력한 계정 ID와 토큰의 계정이 다릅니다`);
    if (me.username.toLowerCase() !== expected)
      throw new ConnectMetaError(`${platform}: 계정이 ${input.expectUsername}이(가) 아닙니다`);
    checked.push({
      platform,
      account: {
        ...me,
        token,
        // Instagram 통합 로그인 토큰은 만료가 없다. Threads는 연결 시각 + 60일(첫 갱신에서 바로잡힌다).
        expiresAt:
          platform === 'instagram'
            ? null
            : new Date(now.getTime() + TOKEN_LIFETIME_MS).toISOString(),
        refreshedAt: now.toISOString(),
        refreshFailedAt: null,
      },
    });
  }
  const lines = [`프로젝트 ${input.projectId}${input.emulatorHost ? ' (에뮬레이터)' : ''}`];
  const saved: string[] = [];
  for (const { platform, account } of checked) {
    try {
      await save(platform, account);
    } catch {
      throw new ConnectMetaError(
        `${saved.length ? `${saved.join(', ')} 저장됨, ` : ''}${platform} 저장 실패 — 다시 실행하면 ${platform}만 넣으면 됩니다`,
      );
    }
    saved.push(platform);
    lines.push(`${platform} @${account.username} 만료 ${account.expiresAt ?? '없음'}`);
  }
  return lines;
}
