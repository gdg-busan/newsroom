'use client';

import { useEffect, useId, useState } from 'react';
import {
  type ClaudeModelSettings,
  DEFAULT_MODEL,
  type ModelInfo,
  USAGE_KINDS,
  type UsageKind,
} from '@/shared/lib/claude';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
import { useSaveMember } from '@/shared/ui/save-bar';
import { Skeleton } from '@/shared/ui/skeleton';
import type { ClaudeModelList } from '../api/use-settings';
import { USAGE_KIND_LABELS } from './cap-form';

const GONE = '선택한 모델을 더 쓸 수 없습니다. 기본 모델로 부릅니다.';
// 기본 모델이 사라지면 호출기는 `DEFAULT_MODEL`로 다시 부른다.
const DEFAULT_GONE = `선택한 모델을 더 쓸 수 없습니다. ${DEFAULT_MODEL}로 부릅니다.`;
const SELECT = 'h-9 w-full min-w-0 rounded-[4px] border border-border bg-sheet px-3 text-[15px]';
const ROW = 'grid grid-cols-1 items-center gap-x-4 gap-y-1 sm:grid-cols-[9rem_minmax(0,22rem)]';

const label = (m: ModelInfo) => (m.priceKnown ? m.displayName : `${m.displayName} (가격 미확인)`);

type Props = {
  stored: ClaudeModelSettings;
  /** 불러오는 중이면 `undefined`. */
  list: ClaudeModelList | undefined;
  listFailed: boolean;
  /** 실패하면 던진다. 저장 바가 실패를 알린다. */
  onSave: (value: ClaudeModelSettings) => Promise<void> | void;
};

/** 설정 「자동화」의 「Claude 모델」. 기본 모델과 작업 종류별 모델을 고른다. */
export function ModelForm({ stored, list, listFailed, onSave }: Props) {
  const uid = useId();
  const [draft, setDraft] = useState(stored);
  const [dirty, setDirty] = useState(false);
  const storedKey = JSON.stringify(stored);
  // biome-ignore lint/correctness/useExhaustiveDependencies: 저장값이 실제로 바뀔 때만 다시 읽는다.
  useEffect(() => {
    if (!dirty) setDraft(stored);
  }, [storedKey, dirty]);

  useSaveMember({
    id: 'claude-models',
    isDirty: dirty,
    submit: async () => {
      await onSave(draft);
      setDirty(false);
      return true;
    },
    validate: async () => true,
    focusInvalid: () => {},
    reset: () => {
      setDraft(stored);
      setDirty(false);
    },
  });

  const edit = (next: ClaudeModelSettings) => {
    setDirty(true);
    setDraft(next);
  };

  const models = list?.models;
  // 기본 모델은 「기본 모델 따름」인 모든 작업과 대체 호출에 쓰이므로 모든 작업에 쓸 수 있어야 한다.
  const choices = (kind: UsageKind | null) =>
    (models ?? []).filter((m) =>
      kind ? m.eligible[kind] : USAGE_KINDS.every((k) => m.eligible[k]),
    );

  const row = (
    key: string,
    text: string,
    value: string,
    kind: UsageKind | null,
    onChange: (v: string) => void,
  ) => {
    const opts = choices(kind);
    // 요청이 실패해 목록이 없으면 사라졌는지 알 수 없으므로 알리지 않는다.
    const gone = !!value && !!models?.length && !opts.some((m) => m.id === value);
    const known = opts.some((m) => m.id === value);
    const id = `${uid}-${key}`;
    return (
      <div key={key} className={ROW}>
        <Label htmlFor={id}>{text}</Label>
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-describedby={gone ? `${id}-gone` : undefined}
          className={SELECT}
        >
          {kind && <option value="">기본 모델 따름</option>}
          {value && !known && <option value={value}>{value}</option>}
          {opts.map((m) => (
            <option key={m.id} value={m.id}>
              {label(m)}
            </option>
          ))}
        </select>
        {gone && (
          <p id={`${id}-gone`} className="text-[13px] text-muted sm:col-start-2">
            {kind ? GONE : DEFAULT_GONE}
          </p>
        )}
      </div>
    );
  };

  return (
    <Panel
      title="Claude 모델"
      titleId="sec-models"
      level={3}
      description="글을 쓰고 정리할 때 부를 모델입니다. 가격을 모르는 모델은 가장 비싼 가격으로 월 한도를 계산합니다."
    >
      {!list && !listFailed ? (
        <Skeleton lines={3} />
      ) : (
        <form onSubmit={(e) => e.preventDefault()} noValidate className="grid gap-3">
          {(listFailed || list?.stale) && (
            <p role="status" className="text-[13px] text-muted">
              모델 목록을 새로 받지 못했습니다. 저장된 목록을 보여 줍니다.
            </p>
          )}
          {row('default', '기본 모델', draft.default ?? DEFAULT_MODEL, null, (v) =>
            // 기본값과 같으면 null로 둬 기본값이 바뀌면 따라간다.
            edit({ ...draft, default: v === DEFAULT_MODEL ? null : v }),
          )}
          {USAGE_KINDS.map((k) =>
            row(k, USAGE_KIND_LABELS[k], draft.byKind[k] ?? '', k, (v) => {
              const byKind = { ...draft.byKind };
              if (v) byKind[k] = v;
              else delete byKind[k];
              edit({ ...draft, byKind });
            }),
          )}
        </form>
      )}
    </Panel>
  );
}
