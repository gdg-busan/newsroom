'use client';

import { useState } from 'react';
import { effectiveAutoSchedule, effectiveLimits, storedLimits } from '@/entities/settings';
import { useOperator } from '@/features/auth';
import {
  AllowlistForm,
  AutoScheduleForm,
  CapForm,
  DomainsForm,
  GoogleConnectionPanel,
  LimitsForm,
  MetaConnectionPanel,
  PhrasesForm,
  StyleSamplesForm,
  usageSummary,
  useMonthUsage,
  useSettings,
  useSettingsActions,
  useStyleSamples,
} from '@/features/manage-settings';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { SectionIndex } from '@/shared/ui/section-index';
import { Skeleton } from '@/shared/ui/skeleton';

const SECTIONS = [
  ['sec-allowlist', '운영진'],
  ['sec-samples', '문체 샘플'],
  ['sec-phrases', '금지 표현'],
  ['sec-domains', '소식 출처'],
  ['sec-usage', 'Claude 사용량'],
  ['sec-schedule', '자동 일정'],
  ['sec-limits', '입력 제한'],
  ['sec-meta', 'Meta 연결'],
  ['sec-google', 'Google Calendar 연결'],
] as const;

export function SettingsPage({ now = new Date() }: { now?: Date }) {
  const operator = useOperator();
  const settings = useSettings();
  const samples = useStyleSamples();
  const usage = useMonthUsage(now);
  const act = useSettingsActions();
  const [error, setError] = useState('');

  // 삭제·저장 실패를 한곳에서 알린다. 각 폼은 자기 입력 오류를 따로 보인다.
  const guard =
    <A extends unknown[]>(fn: (...a: A) => Promise<unknown>) =>
    async (...a: A) => {
      setError('');
      try {
        await fn(...a);
      } catch {
        setError('변경을 저장하지 못했습니다. 다시 시도해 주세요');
      }
    };
  // 폼은 reject를 보고 자기 오류를 띄우므로 저장 함수는 그대로 던진다.
  const save = (patch: Parameters<typeof act.saveSection>[0]) => act.saveSection(patch);

  if (settings.isError || samples.isError || usage.isError) {
    return (
      <div className="grid max-w-3xl gap-8">
        <h1>설정</h1>
        <ErrorState title="설정을 불러오지 못했습니다." onRetry={() => window.location.reload()} />
      </div>
    );
  }
  if (!settings.data || !samples.data || !usage.data || operator.status !== 'ok') {
    return (
      <div className="grid max-w-3xl gap-8">
        <h1>설정</h1>
        <Skeleton lines={6} />
      </div>
    );
  }
  const s = settings.data;
  const { spentUsd, byKind } = usageSummary(usage.data, now);
  const limits = effectiveLimits(s);

  return (
    <div className="grid gap-6">
      <div>
        <h1>설정</h1>
        <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
      </div>
      <SectionIndex label="설정 섹션" sections={SECTIONS}>
        <AllowlistForm
          allowlist={s.allowlist}
          selfEmail={operator.email}
          onAdd={act.addAllowlist}
          onRemove={guard(act.removeAllowlist)}
        />
        <StyleSamplesForm
          samples={samples.data}
          maxChars={limits.styleSampleMaxChars}
          onAdd={act.addSample}
          onDelete={guard(act.deleteSample)}
        />
        {/* 둘 다 한 줄 한 항목 목록이라 넓은 화면에서는 나란히 둔다. */}
        <div className="grid gap-10 xl:grid-cols-2">
          <PhrasesForm
            maxItems={limits.bannedPhrasesMax}
            values={s.bannedPhrases}
            onSave={(v) => save({ bannedPhrases: v })}
          />
          <DomainsForm
            maxItems={limits.newsDomainsMax}
            values={s.newsDomains}
            onSave={(v) => save({ newsDomains: v })}
          />
        </div>
        <CapForm
          capUsd={s.monthlyCapUsd}
          spentUsd={spentUsd}
          byKind={byKind}
          onSave={(v) => save({ monthlyCapUsd: v })}
        />
        <AutoScheduleForm value={effectiveAutoSchedule(s)} onSave={act.saveAutoSchedule} />
        <LimitsForm stored={storedLimits(s)} onSave={act.saveLimits} />
        <MetaConnectionPanel now={now} />
        <GoogleConnectionPanel />
      </SectionIndex>
    </div>
  );
}
