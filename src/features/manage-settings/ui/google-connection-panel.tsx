'use client';

import { useGoogleConnection } from '@/shared/lib/google';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';

/** 설정의 「Google 연결」. 연결은 개발 담당이 서버에서 하므로 상태만 보인다. */
export function GoogleConnectionPanel() {
  const connection = useGoogleConnection();
  const c = connection.data;
  return (
    <section aria-labelledby="sec-google" className="grid gap-6">
      <div className="grid gap-1">
        <h2 id="sec-google" className="text-base">
          Google 연결
        </h2>
        <p className="text-[13px] text-muted">
          연결은 개발 담당이 서버에서 합니다. 운영진은 할 일이 없습니다.
        </p>
      </div>
      {connection.isError ? (
        <ErrorText role="alert">Google Calendar 연결 상태를 불러오지 못했습니다.</ErrorText>
      ) : !c ? (
        <Skeleton lines={1} label="Google Calendar 연결 상태를 불러오는 중입니다" />
      ) : (
        <>
          <p className="text-sm font-semibold">
            {!c.connected
              ? '연결되지 않음'
              : c.needsReauth
                ? '다시 연결이 필요합니다'
                : `${c.accountEmail} 연결됨`}
          </p>
          {c.connected && !c.needsReauth && !c.canReadSheets && (
            <p className="text-[13px] text-muted">
              시트 읽기 권한이 없습니다. 개발 담당에게 다시 연결을 요청해 주세요.
            </p>
          )}
        </>
      )}
    </section>
  );
}
