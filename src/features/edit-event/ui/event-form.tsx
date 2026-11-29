'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type ReactNode, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  type Event,
  type EventOps,
  PUBLIC_FIELD_KEYS,
  PUBLIC_FIELD_LABELS,
  type PublicFieldKey,
  publicFieldSchema,
} from '@/entities/event';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { EVENT_COLOR_LABELS, EVENT_COLORS, EVENT_TONES } from '@/shared/ui/event-color';
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';

const LONG_FIELDS: PublicFieldKey[] = ['goals', 'audience', 'program', 'speakers'];
/** 자동 일정의 기준이 되는 신청 기간. 날짜 입력칸으로 YYYY-MM-DD를 받는다. */
const DATE_FIELDS: PublicFieldKey[] = ['signupOpens', 'signupCloses'];

const formSchema = z.object({
  title: z.string().trim().min(1, '행사 제목을 입력해 주세요'),
  color: z.enum(EVENT_COLORS),
  public: z
    .object(
      Object.fromEntries(PUBLIC_FIELD_KEYS.map((k) => [k, publicFieldSchema])) as Record<
        PublicFieldKey,
        typeof publicFieldSchema
      >,
    )
    .refine((p) => p.signupUrl.value === '' || p.signupUrl.value.startsWith('https://'), {
      path: ['signupUrl', 'value'],
      message: '신청 링크는 https://로 시작해야 합니다',
    }),
  purpose: z.string(),
  retro: z.string(),
  surveySummary: z.string(),
  review: z.object({
    albumUrl: z.string().refine((v) => v === '' || v.startsWith('https://'), {
      message: '링크는 https://로 시작해야 합니다',
    }),
    sheetUrl: z.string().refine((v) => v === '' || v.startsWith('https://'), {
      message: '링크는 https://로 시작해야 합니다',
    }),
  }),
  ops: z.object({ budget: z.string(), contacts: z.string(), notes: z.string() }),
});
type FormValues = z.infer<typeof formSchema>;

/** 행사 상세의 저장 단위. 구역마다 자기 값만 검사하고 저장한다. */
export type EventFormSection = 'overview' | 'ops' | 'retro';
const SECTION_FIELDS = {
  overview: ['title', 'color', 'public', 'purpose'],
  ops: ['ops'],
  retro: ['retro', 'surveySummary', 'review'],
} as const satisfies Record<EventFormSection, readonly (keyof FormValues)[]>;
const SECTION_SCHEMAS = {
  overview: formSchema.pick({ title: true, color: true, public: true, purpose: true }),
  ops: formSchema.pick({ ops: true }),
  retro: formSchema.pick({ retro: true, surveySummary: true, review: true }),
};
/** 구역이 돌려주는 값. 「운영」만 `ops`를 담는다. */
export type EventFormPatch = Partial<FormValues>;

type Props = {
  section: EventFormSection;
  event: Event;
  ops: EventOps;
  onSave: (patch: EventFormPatch) => void | Promise<void>;
  /** 저장 결과 안내. 저장 버튼 옆 알림 영역에 보인다. */
  status?: string;
  /** `seq`가 바뀔 때 공개 정보 값(확정 여부는 그대로)을 폼에 채운다. 저장은 하지 않는다. */
  applyValues?: { seq: number; values: Partial<Record<PublicFieldKey, string>> } | null;
  /** 제안을 폼에 채운 뒤 부르는 콜백. 부모는 이 값을 비워 다시 마운트돼도 되풀이 채우지 않게 한다. */
  onApplied?: (seq: number) => void;
  /** 「후기 재료」 구역에서 링크 아래에 끼워 넣는 칸. 폼의 시트 링크와 요약 입력칸 채우기를 받는다. */
  extra?: (api: { sheetUrl: string; applySummary: (text: string) => void }) => ReactNode;
};

export function EventForm({
  section,
  event,
  ops,
  onSave,
  status = '',
  applyValues = null,
  onApplied,
  extra,
}: Props) {
  const fields = SECTION_FIELDS[section];
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    // 다른 구역의 값(예: 비어 있는 제목)이 이 구역의 저장을 막지 않게 자기 필드만 검사한다.
    resolver: zodResolver(SECTION_SCHEMAS[section] as unknown as typeof formSchema),
    defaultValues: {
      title: event.title,
      color: event.color,
      public: event.public,
      purpose: event.purpose,
      retro: event.retro,
      surveySummary: event.surveySummary,
      review: event.review,
      ops,
    },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: seq가 바뀔 때만 채운다
  useEffect(() => {
    if (!applyValues || section !== 'overview') return;
    for (const [key, value] of Object.entries(applyValues.values)) {
      setValue(`public.${key as PublicFieldKey}.value`, value, { shouldDirty: true });
    }
    onApplied?.(applyValues.seq);
  }, [applyValues?.seq, setValue]);

  const submit = handleSubmit(async (values) => {
    await onSave(Object.fromEntries(fields.map((f) => [f, values[f]])) as EventFormPatch);
  });

  const urlError = errors.public?.signupUrl?.value?.message ?? errors.public?.root?.message;

  return (
    <form onSubmit={submit} noValidate className="grid gap-8">
      {section === 'overview' && (
        <>
          <div className="grid gap-x-10 gap-y-8 xl:grid-cols-2">
            <div className="grid content-start gap-2">
              <label htmlFor="event-title" className="text-[13px] font-semibold">
                행사 제목
              </label>
              <Input
                id="event-title"
                aria-invalid={!!errors.title}
                aria-describedby={errors.title ? 'event-title-error' : undefined}
                {...register('title')}
              />
              {errors.title && <ErrorText id="event-title-error">{errors.title.message}</ErrorText>}
            </div>
            <fieldset className="grid content-start gap-2">
              <legend className="mb-2 text-[13px] font-semibold">행사 색</legend>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                {EVENT_COLORS.map((color) => (
                  <label key={color} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      value={color}
                      className="size-[18px] accent-ink"
                      {...register('color')}
                    />
                    <span
                      aria-hidden="true"
                      className="size-4 rounded-[4px] border"
                      style={{
                        backgroundColor: EVENT_TONES[color].pastel,
                        borderColor: EVENT_TONES[color].core,
                      }}
                    />
                    {EVENT_COLOR_LABELS[color]}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>

          <div className="grid gap-1">
            <h3 className="text-base">공개 정보</h3>
            <p className="text-[13px] text-muted">공개 확정한 항목만 SNS 글에 쓰입니다.</p>
            {/* 넓은 화면에서는 두 줄로 나눠 세로 길이를 줄인다. 줄마다 위 선을 그어 칸이 어긋나 보이지 않게 한다. */}
            <div className="mt-3 grid gap-x-10 border-b border-line xl:grid-cols-2">
              {PUBLIC_FIELD_KEYS.map((key) => {
                const label = PUBLIC_FIELD_LABELS[key];
                const id = `public-${key}`;
                const errorId = `${id}-error`;
                const error = key === 'signupUrl' ? urlError : undefined;
                const Field = LONG_FIELDS.includes(key) ? Textarea : Input;
                return (
                  <div
                    key={key}
                    className="grid gap-2 border-t border-line py-3.5 sm:grid-cols-[6.5rem_minmax(0,1fr)_auto] sm:items-start sm:gap-4"
                  >
                    <label htmlFor={id} className="text-[13px] font-semibold sm:pt-2">
                      {label}
                    </label>
                    <div className="grid gap-1.5">
                      <Field
                        id={id}
                        {...(DATE_FIELDS.includes(key) && { type: 'date' })}
                        aria-invalid={!!error}
                        aria-describedby={error ? errorId : undefined}
                        {...register(`public.${key}.value`)}
                      />
                      {error && <ErrorText id={errorId}>{error}</ErrorText>}
                    </div>
                    <label className="flex cursor-pointer items-center gap-2 text-[13px] sm:pt-2">
                      <input
                        type="checkbox"
                        className="size-[18px] accent-ink"
                        aria-label={`${label} 공개 확정`}
                        {...register(`public.${key}.confirmed`)}
                      />
                      공개 확정
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid gap-2">
            <label htmlFor="event-purpose" className="text-[13px] font-semibold">
              행사 목적
            </label>
            <Textarea id="event-purpose" {...register('purpose')} />
          </div>
        </>
      )}

      {section === 'ops' && (
        <div className="grid gap-1">
          <h3 className="text-base">운영 정보</h3>
          <p className="text-[13px] text-muted">SNS 글에 쓰지 않습니다</p>
          <div className="mt-3 grid gap-x-10 border-b border-line xl:grid-cols-3">
            {(
              [
                ['budget', '예산'],
                ['contacts', '연락처'],
                ['notes', '운영 메모'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="grid content-start gap-2 border-t border-line py-3.5">
                <label htmlFor={`ops-${key}`} className="text-[13px] font-semibold">
                  {label}
                </label>
                <Textarea id={`ops-${key}`} {...register(`ops.${key}`)} />
              </div>
            ))}
          </div>
        </div>
      )}

      {section === 'retro' && (
        <>
          <div className="grid gap-x-10 gap-y-6 xl:grid-cols-2">
            {(
              [
                ['albumUrl', '구글 포토 앨범 링크'],
                ['sheetUrl', '설문 시트 링크'],
              ] as const
            ).map(([key, label]) => {
              const error = errors.review?.[key]?.message;
              return (
                <div key={key} className="grid content-start gap-2">
                  <label htmlFor={`review-${key}`} className="text-[13px] font-semibold">
                    {label}
                  </label>
                  <Input
                    id={`review-${key}`}
                    inputMode="url"
                    aria-invalid={!!error}
                    aria-describedby={error ? `review-${key}-error` : undefined}
                    {...register(`review.${key}`)}
                  />
                  {error && <ErrorText id={`review-${key}-error`}>{error}</ErrorText>}
                </div>
              );
            })}
          </div>
          {extra?.({
            sheetUrl: watch('review.sheetUrl').trim(),
            applySummary: (text) => setValue('surveySummary', text, { shouldDirty: true }),
          })}
          <div className="grid gap-x-10 gap-y-6 xl:grid-cols-2">
            {(
              [
                ['retro', '회고'],
                ['surveySummary', '만족도 요약'],
              ] as const
            ).map(([name, label]) => (
              <div key={name} className="grid content-start gap-2">
                <label htmlFor={`event-${name}`} className="text-[13px] font-semibold">
                  {label}
                </label>
                <Textarea id={`event-${name}`} rows={6} {...register(name)} />
              </div>
            ))}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {SAVE_LABELS[section]}
        </Button>
        <p role="status" className="text-[13px] text-muted">
          {status}
        </p>
      </div>
    </form>
  );
}

const SAVE_LABELS: Record<EventFormSection, string> = {
  overview: '개요 저장',
  ops: '운영 정보 저장',
  retro: '후기 재료 저장',
};
