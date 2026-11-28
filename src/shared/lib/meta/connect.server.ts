import { META_PLATFORMS, type MetaPlatform } from './model';
import { fetchMetaAccount, type MetaAccount, TOKEN_LIFETIME_MS } from './tokens.server';

type Input = {
  expectUsername: string;
  instagram?: { token: string; accountId: string };
  threads?: { token: string };
};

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
      throw new Error(`${platform}: 입력한 계정 ID와 토큰의 계정이 다릅니다`);
    if (me.username.toLowerCase() !== expected)
      throw new Error(`${platform}: 계정이 ${input.expectUsername}이(가) 아닙니다`);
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
  const lines: string[] = [];
  for (const { platform, account } of checked) {
    await save(platform, account);
    lines.push(`${platform} @${account.username} 만료 ${account.expiresAt ?? '없음'}`);
  }
  return lines;
}
