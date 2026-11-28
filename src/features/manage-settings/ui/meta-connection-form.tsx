'use client';

import { TriangleAlert } from 'lucide-react';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import {
  META_PLATFORM_LABELS,
  META_PLATFORMS,
  type MetaAccountStatus,
  type MetaPlatform,
  metaWarning,
} from '@/shared/lib/meta';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';
import { useMetaConnection } from '../api/use-meta-connection';

const stamp = (iso: string) => `${seoulDate(iso).replaceAll('-', '.')} ${seoulTime(iso)}`;

function Stamp({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} className="font-mono text-[13px]">
      {stamp(iso)}
    </time>
  );
}

/** 설정의 「Meta 연결」. 연결은 개발 담당이 서버에서 하므로 상태만 보인다. */
export function MetaConnectionPanel({ now = new Date() }: { now?: Date }) {
  const connection = useMetaConnection();
  return (
    <section aria-labelledby="sec-meta" className="grid gap-6">
      <div className="grid gap-1">
        <h2 id="sec-meta" className="text-base">
          Meta 연결
        </h2>
        <p className="text-[13px] text-muted">
          두 플랫폼이 모두 연결돼 있으면 승인할 때 「자동 발행」을 고를 수 있습니다. 연결과 갱신은
          서비스가 알아서 합니다.
        </p>
      </div>
      {connection.isError ? (
        <ErrorText role="alert">Meta 연결 상태를 불러오지 못했습니다.</ErrorText>
      ) : connection.isPending ? (
        <Skeleton lines={2} label="Meta 연결 상태를 불러오는 중입니다" />
      ) : (
        META_PLATFORMS.map((p) => (
          <PlatformStatus key={p} platform={p} account={connection.data[p]} now={now} />
        ))
      )}
    </section>
  );
}

/** 발행 달력 위 경고. 만료 14일 전이거나 갱신에 실패한 연결이 있을 때만 내용이 생긴다. */
export function MetaConnectionWarning({ now = new Date() }: { now?: Date }) {
  const { data } = useMetaConnection();
  const warnings = META_PLATFORMS.flatMap((p) => {
    const a = data?.[p];
    const w = a && metaWarning(a, now);
    return w ? [`${META_PLATFORM_LABELS[p]}: ${w}`] : [];
  });
  return (
    <div role="alert">
      {warnings.map((w) => (
        <p key={w} className="flex items-center gap-1.5 text-[13px] text-ink">
          <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
          {w}
        </p>
      ))}
    </div>
  );
}

function PlatformStatus({
  platform,
  account,
  now,
}: {
  platform: MetaPlatform;
  account: MetaAccountStatus | null;
  now: Date;
}) {
  const headingId = `meta-${platform}`;
  const warning = account && metaWarning(account, now);
  return (
    <section aria-labelledby={headingId} className="grid gap-2.5 border-t border-line pt-4">
      <h3 id={headingId} className="text-sm font-bold">
        {META_PLATFORM_LABELS[platform]}
      </h3>
      {account ? (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-muted">계정</dt>
          <dd className="font-semibold">@{account.username} 연결됨</dd>
          <dt className="text-muted">만료</dt>
          <dd>{account.expiresAt ? <Stamp iso={account.expiresAt} /> : '만료 없음'}</dd>
          <dt className="text-muted">마지막 갱신</dt>
          <dd>
            <Stamp iso={account.refreshedAt} />
          </dd>
          {account.refreshFailedAt && (
            <>
              <dt className="text-muted">갱신 실패</dt>
              <dd>
                <Stamp iso={account.refreshFailedAt} />
              </dd>
            </>
          )}
        </dl>
      ) : (
        <p className="text-sm text-muted">아직 연결되지 않았습니다. 개발 담당에게 알려 주세요</p>
      )}
      <div role="alert">
        {warning && (
          <p className="flex items-center gap-1.5 text-[13px] text-ink">
            <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
            {warning}
          </p>
        )}
      </div>
    </section>
  );
}
