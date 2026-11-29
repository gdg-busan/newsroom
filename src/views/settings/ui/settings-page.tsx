'use client';

import Link from 'next/link';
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
  ModelForm,
  PhrasesForm,
  StyleSamplesForm,
  usageSummary,
  useClaudeModels,
  useMonthUsage,
  useSettings,
  useSettingsActions,
  useStyleSamples,
} from '@/features/manage-settings';
import { VOICE_GUIDE } from '@/shared/lib/prompting';
import { cn } from '@/shared/lib/utils';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { Panel } from '@/shared/ui/panel';
import { SaveBar, SaveGroup } from '@/shared/ui/save-bar';
import { Skeleton } from '@/shared/ui/skeleton';
import { SETTINGS_SECTIONS, type SettingsSection } from '../model/sections';

export function SettingsPage({
  section = 'team',
  now = new Date(),
}: {
  section?: SettingsSection;
  now?: Date;
}) {
  const operator = useOperator();
  const settings = useSettings();
  const samples = useStyleSamples();
  const usage = useMonthUsage(now);
  // Models API를 부를 수 있으므로 「자동화」 하위 화면에서만 받는다.
  const claudeModels = useClaudeModels(section === 'automation');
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
  // 저장 바가 reject를 보고 실패를 알리므로 저장 함수는 그대로 던진다.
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

  const title = SETTINGS_SECTIONS.find(([id]) => id === section)?.[1];

  return (
    // 하위 화면마다 저장 바를 따로 둔다. 옮길 때 바꾼 값이 있으면 저장 바가 먼저 묻는다.
    <SaveGroup key={section}>
      <div className="grid gap-6">
        <div>
          <h1>설정</h1>
          <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
        </div>
        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[13rem_minmax(0,1fr)]">
          <nav aria-label="설정 메뉴" className="lg:sticky lg:top-6 lg:self-start">
            <ul className="flex flex-wrap gap-1 lg:grid">
              {SETTINGS_SECTIONS.map(([id, label]) => (
                <li key={id}>
                  <Link
                    href={`/settings?section=${id}`}
                    data-plain
                    aria-current={id === section ? 'page' : undefined}
                    className={cn(
                      'block rounded-md border px-3 py-2 text-sm',
                      id === section
                        ? 'border-line bg-sheet font-semibold'
                        : 'border-transparent hover:bg-hover',
                    )}
                  >
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <div className="grid min-w-0 content-start gap-6">
            <h2>{title}</h2>
            {section === 'team' && (
              <AllowlistForm
                allowlist={s.allowlist}
                selfEmail={operator.email}
                onAdd={act.addAllowlist}
                onRemove={guard(act.removeAllowlist)}
              />
            )}
            {section === 'quality' && (
              <>
                <VoiceGuidePanel />
                <StyleSamplesForm
                  samples={samples.data}
                  maxChars={limits.styleSampleMaxChars}
                  onAdd={act.addSample}
                  onDelete={guard(act.deleteSample)}
                />
                {/* 둘 다 한 줄 한 항목 목록이라 넓은 화면에서는 나란히 둔다. */}
                <div className="grid gap-6 xl:grid-cols-2">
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
                <LimitsForm stored={storedLimits(s)} onSave={act.saveLimits} />
              </>
            )}
            {section === 'automation' && (
              <>
                <CapForm
                  capUsd={s.monthlyCapUsd}
                  spentUsd={spentUsd}
                  byKind={byKind}
                  onSave={(v) => save({ monthlyCapUsd: v })}
                />
                <ModelForm
                  stored={s.claudeModels}
                  list={claudeModels.data}
                  listFailed={claudeModels.isError}
                  onSave={act.saveClaudeModels}
                />
                <AutoScheduleForm value={effectiveAutoSchedule(s)} onSave={act.saveAutoSchedule} />
              </>
            )}
            {section === 'connections' && (
              <>
                <MetaConnectionPanel now={now} />
                <GoogleConnectionPanel />
              </>
            )}
          </div>
        </div>
      </div>
      <SaveBar />
    </SaveGroup>
  );
}

/** 기본 문체 기준(`VOICE_GUIDE`)을 읽기 전용으로 그린다. 「## 」 줄은 소제목, 「- 」 줄은 목록, 나머지는 문단이다. */
function VoiceGuidePanel() {
  const blocks: React.ReactNode[] = [];
  let items: string[] = [];
  const flush = () => {
    if (!items.length) return;
    blocks.push(
      <ul key={blocks.length} className="grid list-disc gap-1 pl-5">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>,
    );
    items = [];
  };
  for (const line of VOICE_GUIDE.split('\n')) {
    if (line.startsWith('- ')) {
      items.push(line.slice(2));
      continue;
    }
    flush();
    if (line.startsWith('## ')) {
      blocks.push(
        <h4 key={blocks.length} className="mt-4 font-semibold first:mt-0">
          {line.slice(3)}
        </h4>,
      );
    } else if (line.trim()) {
      blocks.push(<p key={blocks.length}>{line}</p>);
    }
  }
  flush();
  return (
    <Panel
      level={3}
      title="기본 문체 기준"
      description="AI가 글을 쓰고 검사할 때 따르는 기준입니다. 바꾸려면 개발 담당에게 알려 주세요."
    >
      <div className="grid gap-2">{blocks}</div>
    </Panel>
  );
}
