'use client';

import { useEffect, useId, useState } from 'react';
import {
  type AutoSchedule,
  COUNTDOWN_MAX_ITEMS,
  DAY_BOUNDS,
  DEFAULT_AUTO_SCHEDULE,
} from '@/entities/settings';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';

type OffsetKey =
  | 'teaser'
  | 'recruitOpen'
  | 'speakerCall'
  | 'deadlineReminder'
  | 'dayBefore'
  | 'review';

/** 기준일 문구와 방향. 방향(앞·뒤)은 기본값의 부호를 따른다. */
const ITEMS: { key: OffsetKey; label: string; anchor: string; note?: string }[] = [
  { key: 'teaser', label: '광고', anchor: '행사' },
  {
    key: 'recruitOpen',
    label: '모집 오픈',
    anchor: '행사',
    note: '신청 시작일이 정해져 있으면 그날 올립니다. 없을 때만 이 날짜를 씁니다.',
  },
  {
    key: 'speakerCall',
    label: '발표자 모집',
    anchor: '행사',
    note: '발표자를 받는 행사만 켭니다.',
  },
  {
    key: 'deadlineReminder',
    label: '마감 리마인드',
    anchor: '신청 마감',
    note: '신청이 정원의 80%에 먼저 닿으면 그때 바로 올립니다.',
  },
  { key: 'dayBefore', label: '전날 안내', anchor: '행사' },
  { key: 'review', label: '회고', anchor: '행사' },
];
const after = (k: OffsetKey) => DEFAULT_AUTO_SCHEDULE[k].offsetDays > 0;

type Draft = {
  offsets: Record<OffsetKey, { enabled: boolean; days: string }>;
  countdown: { enabled: boolean; days: string };
  draftLeadDays: string;
  publishTime: string;
};

const toDraft = (v: AutoSchedule): Draft => ({
  offsets: Object.fromEntries(
    ITEMS.map(({ key }) => [
      key,
      { enabled: v[key].enabled, days: String(Math.abs(v[key].offsetDays)) },
    ]),
  ) as Draft['offsets'],
  countdown: { enabled: v.countdown.enabled, days: v.countdown.days.join(', ') },
  draftLeadDays: String(v.draftLeadDays),
  publishTime: v.publishTime,
});

const [DMIN, DMAX] = DAY_BOUNDS;
const dayError = `${DMIN}일부터 ${DMAX}일까지 정수로 넣어 주세요`;
const isDay = (t: string, min: number, max: number) => {
  const n = Number(t);
  return t.trim() !== '' && Number.isInteger(n) && n >= min && n <= max;
};

function parseCountdown(text: string): number[] | undefined {
  const parts = text.split(/[,\s]+/).filter(Boolean);
  if (parts.length < 1 || parts.length > COUNTDOWN_MAX_ITEMS) return undefined;
  if (!parts.every((p) => isDay(p, 1, 60))) return undefined;
  return [...new Set(parts.map(Number))].sort((a, b) => b - a);
}

const ROW =
  'grid items-center gap-x-4 gap-y-1 border-t border-line py-2.5 sm:grid-cols-[9rem_15rem_1fr]';
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 설정의 「자동 일정」. 새 행사의 단계별 예정일 기본값이다. 이미 만든 행사의 일정은 바뀌지 않는다. */
export function AutoScheduleForm({
  value,
  onSave,
}: {
  value: AutoSchedule;
  /** 기본값과 다른 항목만 넘긴다. 빠진 항목은 저장값을 지워 기본값을 따른다. */
  onSave: (changed: Partial<AutoSchedule>) => Promise<void> | void;
}) {
  const uid = useId();
  const [draft, setDraft] = useState(() => toDraft(value));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');
  const [pending, setPending] = useState(false);
  useEffect(() => {
    if (!dirty) setDraft(toDraft(value));
  }, [value, dirty]);

  const edit = (next: Draft) => {
    setDirty(true);
    setDraft(next);
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setDone('');
    const err: Record<string, string> = {};
    const next = { ...DEFAULT_AUTO_SCHEDULE } as AutoSchedule;
    for (const { key } of ITEMS) {
      const { enabled, days } = draft.offsets[key];
      if (!isDay(days, DMIN, DMAX)) err[key] = dayError;
      else next[key] = { enabled, offsetDays: (after(key) ? 1 : -1) * Number(days) };
    }
    const cd = parseCountdown(draft.countdown.days);
    if (!cd)
      err.countdown = `1일부터 60일까지의 숫자를 쉼표로 나눠 ${COUNTDOWN_MAX_ITEMS}개까지 넣어 주세요. 예: 7, 3`;
    else next.countdown = { enabled: draft.countdown.enabled, days: cd };
    if (!isDay(draft.draftLeadDays, 1, 14))
      err.draftLeadDays = '1일부터 14일까지 정수로 넣어 주세요';
    else next.draftLeadDays = Number(draft.draftLeadDays);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.publishTime))
      err.publishTime = '시각을 09:30처럼 넣어 주세요';
    else next.publishTime = draft.publishTime;
    setErrors(err);
    if (Object.keys(err).length > 0) return;
    // 기본값과 같은 항목은 저장하지 않는다. 나중에 기본값이 바뀌면 그대로 따라간다.
    const changed: Partial<AutoSchedule> = {};
    for (const k of Object.keys(next) as (keyof AutoSchedule)[]) {
      if (!same(next[k], DEFAULT_AUTO_SCHEDULE[k]))
        (changed as Record<string, unknown>)[k] = next[k];
    }
    setPending(true);
    try {
      await onSave(changed);
      setDirty(false);
      setDone('저장했습니다');
    } catch {
      setErrors({ form: '저장하지 못했습니다. 다시 시도해 주세요' });
    } finally {
      setPending(false);
    }
  }

  const field = (k: string) => ({
    'aria-invalid': errors[k] ? (true as const) : undefined,
    'aria-describedby': errors[k] ? `${uid}-${k}-error` : undefined,
  });
  const check = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <label className="flex items-center gap-2 text-sm font-semibold">
      <input
        type="checkbox"
        className="size-[18px] accent-ink"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
  const err = (k: string) =>
    errors[k] && (
      <div role="alert" className="sm:col-span-3">
        <ErrorText id={`${uid}-${k}-error`}>{errors[k]}</ErrorText>
      </div>
    );
  const note = (text: string) => <p className="text-[13px] text-muted">{text}</p>;

  return (
    <section aria-labelledby="sec-schedule" className="grid gap-4">
      <h2 id="sec-schedule" className="text-base">
        자동 일정
      </h2>
      <p className="max-w-prose text-[13px] text-muted">
        새 행사를 만들 때 단계별 예정일을 계산하는 기준입니다. 이미 만든 행사의 일정은 바뀌지
        않습니다. 글은 승인 없이 게시되지 않습니다.
      </p>
      <form onSubmit={submit} noValidate className="grid max-w-3xl gap-4">
        <div>
          {ITEMS.map(({ key, label, anchor, note: text }) => (
            <fieldset key={key} className={`${ROW} min-w-0`}>
              <legend className="sr-only">{label}</legend>
              {check(label, draft.offsets[key].enabled, (enabled) =>
                edit({
                  ...draft,
                  offsets: { ...draft.offsets, [key]: { ...draft.offsets[key], enabled } },
                }),
              )}
              <div className="flex items-center gap-2 text-sm">
                <span>{anchor}</span>
                <Input
                  type="number"
                  inputMode="numeric"
                  className="max-w-20"
                  aria-label={`${label} 일수`}
                  value={draft.offsets[key].days}
                  {...field(key)}
                  onChange={(e) =>
                    edit({
                      ...draft,
                      offsets: {
                        ...draft.offsets,
                        [key]: { ...draft.offsets[key], days: e.target.value },
                      },
                    })
                  }
                />
                <span>{after(key) ? '일 뒤' : '일 전'}</span>
              </div>
              {text ? note(text) : <span />}
              {err(key)}
            </fieldset>
          ))}
          <fieldset className={`${ROW} min-w-0`}>
            <legend className="sr-only">카운트다운</legend>
            {check('카운트다운', draft.countdown.enabled, (enabled) =>
              edit({ ...draft, countdown: { ...draft.countdown, enabled } }),
            )}
            <div className="flex items-center gap-2 text-sm">
              <span>D-</span>
              <Input
                className="max-w-36"
                aria-label="카운트다운 D-값"
                value={draft.countdown.days}
                {...field('countdown')}
                onChange={(e) =>
                  edit({ ...draft, countdown: { ...draft.countdown, days: e.target.value } })
                }
              />
            </div>
            {note('행사 며칠 전에 올릴지 쉼표로 나눠 적습니다. 7, 3이면 7일 전과 3일 전입니다.')}
            {err('countdown')}
          </fieldset>
          <div className={ROW}>
            <Label htmlFor={`${uid}-lead`}>초안 준비</Label>
            <div className="flex items-center gap-2 text-sm">
              <span>예정일</span>
              <Input
                id={`${uid}-lead`}
                type="number"
                inputMode="numeric"
                className="max-w-20"
                value={draft.draftLeadDays}
                {...field('draftLeadDays')}
                onChange={(e) => edit({ ...draft, draftLeadDays: e.target.value })}
              />
              <span>일 전</span>
            </div>
            {note('이 시점에 초안을 만듭니다.')}
            {err('draftLeadDays')}
          </div>
          <div className={`${ROW} border-b`}>
            <Label htmlFor={`${uid}-time`}>게시 시각</Label>
            <Input
              id={`${uid}-time`}
              type="time"
              className="max-w-32"
              value={draft.publishTime}
              {...field('publishTime')}
              onChange={(e) => edit({ ...draft, publishTime: e.target.value })}
            />
            {note('초안의 예약 시각을 예정일의 이 시각(서울)으로 채웁니다.')}
            {err('publishTime')}
          </div>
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
