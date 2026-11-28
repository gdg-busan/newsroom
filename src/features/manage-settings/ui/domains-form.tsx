'use client';

import { ListForm } from './list-form';

const HOSTNAME = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/i;
const checkHostname = (d: string) =>
  HOSTNAME.test(d) ? undefined : '도메인만 적어 주세요(https://나 경로 없이)';

export function DomainsForm(props: {
  values: string[];
  onSave: (v: string[]) => Promise<void> | void;
}) {
  return (
    <ListForm
      id="sec-domains"
      title="소식 출처"
      label="소식 출처 도메인"
      hint="한 줄에 하나씩 적습니다. 주간 소식은 이 도메인에서만 찾습니다. 비워 두면 기본 도메인을 씁니다. 예: blog.google"
      maxItems={100}
      checkItem={checkHostname}
      {...props}
    />
  );
}
