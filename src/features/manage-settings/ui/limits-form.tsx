'use client';

import { useEffect, useId, useState } from 'react';
import { DEFAULT_LIMITS, LIMIT_BOUNDS, type LimitKey, type Limits } from '@/entities/settings';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

const FIELDS: { key: LimitKey; label: string; unit: string }[] = [
  { key: 'memoMaxChars', label: '운영진 메모 최대 글자 수', unit: '자' },
  { key: 'styleSampleMaxChars', label: '문체 샘플 최대 글자 수', unit: '자' },
  { key: 'styleSamplesPerChannel', label: '채널별 문체 샘플 사용 개수', unit: '개' },
  { key: 'reviseInstructionMaxChars', label: 'AI 수정 요청 최대 글자 수', unit: '자' },
  { key: 'bannedPhrasesMax', label: '금지 표현 최대 개수', unit: '개' },
  { key: 'newsDomainsMax', label: '소식 출처 최대 개수', unit: '개' },
];

type Draft = Record<LimitKey, string>;
const toDraft = (stored: Partial<Limits>): Draft =>
  Object.fromEntries(
    FIELDS.map(({ key }) => [key, stored[key] === undefined ? '' : String(stored[key])]),
  ) as Draft;

function check(key: LimitKey, text: string): string | undefined {
  if (text.trim() === '') return undefined;
  const [min, max] = LIMIT_BOUNDS[key];
  const n = Number(text);
  return Number.isInteger(n) && n >= min && n <= max
    ? undefined
    : `${min} 이상 ${max} 이하의 정수를 넣어 주세요`;
}

/** 설정의 「입력 제한」. 비운 항목은 기본값을 쓴다. `stored`는 저장된 값 중 올바른 것만이다. */
export function LimitsForm({
  stored,
  onSave,
}: {
  stored: Partial<Limits>;
  onSave: (values: Partial<Limits>) => Promise<void> | void;
}) {
  const uid = useId();
  const [draft, setDraft] = useState(() => toDraft(stored));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<LimitKey | 'form', string>>>({});
  const [done, setDone] = useState('');
  const [pending, setPending] = useState(false);
  // 다른 운영진의 저장이 들어오면 편집 중이 아닐 때만 덮어쓴다.
  useEffect(() => {
    if (!dirty) setDraft(toDraft(stored));
  }, [stored, dirty]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone('');
    const next: typeof errors = {};
    for (const { key } of FIELDS) {
      const msg = check(key, draft[key]);
      if (msg) next[key] = msg;
    }
    setErrors(next);
    if (Object.keys(next).length > 0) return;
    const values: Partial<Limits> = {};
    for (const { key } of FIELDS) if (draft[key].trim() !== '') values[key] = Number(draft[key]);
    setPending(true);
    try {
      await onSave(values);
      setDirty(false);
      setDone('저장했습니다');
    } catch {
      setErrors({ form: '저장하지 못했습니다. 다시 시도해 주세요' });
    } finally {
      setPending(false);
    }
  }

  return (
    <section aria-labelledby="sec-limits" className="grid gap-4">
      <h2 id="sec-limits" className="text-base">
        입력 제한
      </h2>
      <p className="max-w-prose text-[13px] text-muted">
        글자 수와 개수의 상한입니다. 비워 두면 기본값을 씁니다. 이미 저장한 내용은 줄여도 지워지지
        않고, 새로 넣을 때와 글을 만들 때부터 적용됩니다.
      </p>
      <form onSubmit={submit} noValidate className="grid max-w-3xl gap-4">
        <div>
          {FIELDS.map(({ key, label, unit }) => {
            const [min, max] = LIMIT_BOUNDS[key];
            const id = `${uid}-${key}`;
            return (
              <div
                key={key}
                className="grid items-center gap-x-4 gap-y-1 border-t border-line py-2.5 last:border-b sm:grid-cols-[1fr_9rem_13rem]"
              >
                <Label htmlFor={id}>{label}</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id={id}
                    type="number"
                    inputMode="numeric"
                    className="max-w-28"
                    placeholder={String(DEFAULT_LIMITS[key])}
                    value={draft[key]}
                    aria-invalid={errors[key] ? true : undefined}
                    aria-describedby={errors[key] ? `${id}-hint ${id}-error` : `${id}-hint`}
                    onChange={(e) => {
                      setDirty(true);
                      setDraft({ ...draft, [key]: e.target.value });
                    }}
                  />
                  <span className="text-sm">{unit}</span>
                </div>
                <p id={`${id}-hint`} className="text-[13px] text-muted">
                  기본 {DEFAULT_LIMITS[key]} · {min}~{max}
                </p>
                {errors[key] && (
                  <div role="alert" className="sm:col-span-3">
                    <ErrorText id={`${id}-error`}>{errors[key]}</ErrorText>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <Button type="submit" className="w-fit" disabled={pending}>
          저장
        </Button>
        <div role="alert">{errors.form && <ErrorText>{errors.form}</ErrorText>}</div>
        <p role="status" className="text-[13px] text-muted">
          {dirty ? '' : done}
        </p>
      </form>
    </section>
  );
}
