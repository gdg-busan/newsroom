'use client';

import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import {
  META_PLATFORM_LABELS,
  META_PLATFORMS,
  type MetaAccountStatus,
  type MetaPlatform,
  metaWarning,
} from '@/shared/lib/meta';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { useConnectMeta, useDisconnectMeta, useMetaConnection } from '../api/use-meta-connection';

const stamp = (iso: string) => `${seoulDate(iso).replaceAll('-', '.')} ${seoulTime(iso)}`;

/** 설정의 「Meta 연결」. 플랫폼별 연결 상태와 토큰 붙여넣기. 토큰은 화면에 다시 보이지 않는다. */
export function MetaConnectionForm({ now = new Date() }: { now?: Date }) {
  const connection = useMetaConnection();
  return (
    <section aria-labelledby="sec-meta" className="grid gap-6">
      <div className="grid gap-1">
        <h2 id="sec-meta" className="text-base">
          Meta 연결
        </h2>
        <p className="text-[13px] text-muted">
          두 플랫폼을 모두 연결하면 승인할 때 「자동 발행」을 고를 수 있습니다. Meta 개발자
          대시보드에서 만든 장기 토큰을 붙여 넣습니다.
        </p>
      </div>
      {connection.isError ? (
        <ErrorText role="alert">Meta 연결 상태를 불러오지 못했습니다.</ErrorText>
      ) : connection.isPending ? (
        <p className="text-sm text-muted">불러오는 중입니다.</p>
      ) : (
        META_PLATFORMS.map((p) => (
          <PlatformConnection key={p} platform={p} account={connection.data[p]} now={now} />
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

function PlatformConnection({
  platform,
  account,
  now,
}: {
  platform: MetaPlatform;
  account: MetaAccountStatus | null;
  now: Date;
}) {
  const connect = useConnectMeta();
  const disconnect = useDisconnectMeta();
  const [token, setToken] = useState('');
  const [accountId, setAccountId] = useState('');
  const [done, setDone] = useState('');
  const label = META_PLATFORM_LABELS[platform];
  const headingId = `meta-${platform}`;
  const inputId = `meta-${platform}-token`;
  const errorId = `meta-${platform}-error`;
  const idInputId = `meta-${platform}-account-id`;
  const idHelpId = `meta-${platform}-account-id-help`;
  const needsId = platform === 'instagram';
  const idValid = !needsId || /^\d+$/.test(accountId.trim());
  const idFormatError = needsId && accountId.trim() !== '' && !idValid;
  const idFormatErrorId = `meta-${platform}-account-id-error`;
  const idServerError = needsId && !!connect.error?.message.includes('계정 ID');
  const warning = account && metaWarning(account, now);
  const error = connect.error ?? disconnect.error;
  const busy = connect.isPending || disconnect.isPending;

  function onConnect() {
    setDone('');
    disconnect.reset();
    connect.mutate(
      { platform, token: token.trim(), ...(needsId && { accountId: accountId.trim() }) },
      {
        onSuccess: () => {
          setToken('');
          setAccountId('');
          setDone(`${label} 계정을 연결했습니다`);
        },
      },
    );
  }

  function onDisconnect() {
    setDone('');
    connect.reset();
    disconnect.mutate(platform, { onSuccess: () => setDone(`${label} 연결을 해제했습니다`) });
  }

  return (
    <section aria-labelledby={headingId} className="grid gap-2.5 border-t border-line pt-4">
      <h3 id={headingId} className="text-sm font-bold">
        {label}
      </h3>
      {account ? (
        <p className="text-sm">
          연결됨 · <span className="font-semibold">@{account.username}</span> · 만료{' '}
          {account.expiresAt ? (
            <time dateTime={account.expiresAt} className="font-mono text-[13px]">
              {stamp(account.expiresAt)}
            </time>
          ) : (
            '없음'
          )}
        </p>
      ) : (
        <p className="text-sm text-muted">연결되지 않았습니다.</p>
      )}
      <div role="alert">
        {warning && (
          <p className="flex items-center gap-1.5 text-[13px] text-ink">
            <TriangleAlert aria-hidden="true" className="size-3.5 shrink-0" />
            {warning}
          </p>
        )}
      </div>
      {needsId && (
        <>
          <Label htmlFor={idInputId}>Instagram 계정 ID</Label>
          <Input
            id={idInputId}
            inputMode="numeric"
            autoComplete="off"
            spellCheck={false}
            className="max-w-md"
            required
            value={accountId}
            aria-invalid={idFormatError || idServerError || undefined}
            aria-describedby={[idHelpId, idFormatError && idFormatErrorId, idServerError && errorId]
              .filter(Boolean)
              .join(' ')}
            onChange={(e) => setAccountId(e.target.value)}
          />
          <div role="alert">
            {idFormatError && <ErrorText id={idFormatErrorId}>숫자만 입력해 주세요</ErrorText>}
          </div>
          <p id={idHelpId} className="text-[13px] text-muted">
            Meta 앱 대시보드의 Instagram 계정 아래 숫자
          </p>
        </>
      )}
      <Label htmlFor={inputId}>{label} 토큰</Label>
      <div className="flex flex-wrap gap-2">
        <Input
          id={inputId}
          type="password"
          autoComplete="off"
          spellCheck={false}
          className="max-w-md"
          value={token}
          aria-invalid={connect.isError || undefined}
          aria-describedby={connect.isError && !idServerError ? errorId : undefined}
          onChange={(e) => setToken(e.target.value)}
        />
        <Button type="button" disabled={!token.trim() || !idValid || busy} onClick={onConnect}>
          연결
        </Button>
        {account && (
          <Button type="button" variant="outline" disabled={busy} onClick={onDisconnect}>
            연결 해제
          </Button>
        )}
      </div>
      <div role="alert">{error && <ErrorText id={errorId}>{error.message}</ErrorText>}</div>
      <p role="status" className="text-[13px] text-muted">
        {connect.isPending ? '토큰을 확인하고 있습니다' : done}
      </p>
    </section>
  );
}
