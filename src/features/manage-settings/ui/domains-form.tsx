'use client';

import { ListForm } from './list-form';

export function DomainsForm(props: {
  values: string[];
  onSave: (v: string[]) => Promise<void> | void;
}) {
  return (
    <ListForm
      id="sec-domains"
      title="소식 출처"
      label="소식 출처 도메인"
      hint="한 줄에 하나씩 적습니다. 주간 소식은 이 도메인에서만 찾습니다. 예: blog.google"
      {...props}
    />
  );
}
