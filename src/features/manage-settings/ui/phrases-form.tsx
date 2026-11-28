'use client';

import { ListForm } from './list-form';

export function PhrasesForm(props: {
  values: string[];
  onSave: (v: string[]) => Promise<void> | void;
}) {
  return (
    <ListForm
      id="sec-phrases"
      title="금지 표현"
      label="금지 표현 목록"
      hint="한 줄에 하나씩 적습니다. 글에 들어 있으면 승인 전에 검사에서 알려 줍니다. 비워 두면 기본 목록을 씁니다."
      maxItems={200}
      maxLength={100}
      {...props}
    />
  );
}
