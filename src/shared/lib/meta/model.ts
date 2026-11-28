import { z } from 'zod';

export const META_PLATFORMS = ['instagram', 'threads'] as const;
export type MetaPlatform = (typeof META_PLATFORMS)[number];
export const META_PLATFORM_LABELS: Record<MetaPlatform, string> = {
  instagram: '인스타그램',
  threads: '스레드',
};

/** 채널 하나의 자동 발행 진행 상태. 컨테이너·미디어 id를 남겨 다시 시도할 때 이어 간다. */
export const channelPublishSchema = z.object({
  state: z.enum(['pending', 'container', 'published', 'failed']),
  containerId: z.string().nullable(),
  mediaId: z.string().nullable(),
  permalink: z.string().nullable(),
  error: z.string().nullable(),
  attemptedAt: z.string().nullable(),
  /** 글을 고치기 전 내용으로 만든 컨테이너·미디어다. 게시 작업이 예전 내용을 올리지 않도록 표시한다. */
  stale: z.boolean().default(false),
});
export type ChannelPublish = z.infer<typeof channelPublishSchema>;

export const META_EXPIRED_MESSAGE = 'Meta 연결이 만료됐습니다. 개발 담당에게 알려 주세요.';
/** 고치기 전 내용의 컨테이너가 이미 게시됐을 수 있는 채널. 주소를 추측하지 않고 사람이 확인하게 한다. */
export const META_STALE_PUBLISHED_MESSAGE =
  '예전 내용이 이미 게시됐을 수 있습니다. 계정을 확인하고 직접 올리기로 기록해 주세요';
/** 게시 응답을 잃어 Meta에는 올라갔지만 주소를 모르는 채널. 다시 시도해도 같으므로 직접 기록하게 한다. */
export const META_ALREADY_PUBLISHED_MESSAGE =
  '이미 올라갔지만 게시물 주소를 받지 못했습니다. 직접 올리기로 바꾸고 주소를 기록하세요.';

/** 설정 화면에 보이는 연결 정보. 토큰은 담지 않는다. */
export type MetaAccountStatus = {
  username: string;
  /** `null`은 만료 없음. */
  expiresAt: string | null;
  refreshedAt: string;
  refreshFailedAt: string | null;
};
export type MetaConnectionStatus = Record<MetaPlatform, MetaAccountStatus | null>;

export const META_WARN_BEFORE_MS = 14 * 24 * 60 * 60 * 1000;

/** 만료됐거나 14일 안에 만료되거나 갱신에 실패했으면 경고 문구, 아니면 `null`. */
export function metaWarning(account: MetaAccountStatus, now: Date): string | null {
  if (!account.expiresAt) return null;
  const left = Date.parse(account.expiresAt) - now.getTime();
  if (left <= 0) return META_EXPIRED_MESSAGE;
  if (account.refreshFailedAt)
    return '토큰 갱신에 실패했습니다. 만료 전에 개발 담당에게 알려 주세요.';
  if (left <= META_WARN_BEFORE_MS) return '14일 안에 연결이 만료됩니다. 개발 담당에게 알려 주세요.';
  return null;
}

/** 두 플랫폼이 모두 연결돼 있고 만료되지 않았다. */
export function canAutoPublish(status: MetaConnectionStatus | undefined, now: Date): boolean {
  return META_PLATFORMS.every((p) => {
    const a = status?.[p];
    return !!a && (!a.expiresAt || Date.parse(a.expiresAt) > now.getTime());
  });
}
