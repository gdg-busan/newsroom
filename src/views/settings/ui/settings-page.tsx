'use client';

import { MetaConnectionForm } from '@/features/manage-settings';

// ponytail: 설정 화면의 나머지(허용 목록·금지 표현·월 한도)는 Task 12에서 이 주위에 더한다.
export function SettingsPage() {
  return (
    <div className="grid max-w-3xl gap-8">
      <h1>설정</h1>
      <MetaConnectionForm />
    </div>
  );
}
