'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect } from 'react';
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
  ops: z.object({ budget: z.string(), contacts: z.string(), notes: z.string() }),
});
type FormValues = z.infer<typeof formSchema>;

type Props = {
  event: Event;
  ops: EventOps;
  onSave: (next: Event, ops: EventOps) => void | Promise<void>;
  /** 저장 결과 안내. 저장 버튼 옆 알림 영역에 보인다. */
  status?: string;
  /** `seq`가 바뀔 때 공개 정보 값(확정 여부는 그대로)을 폼에 채운다. 저장은 하지 않는다. */
  applyValues?: { seq: number; values: Partial<Record<PublicFieldKey, string>> } | null;
  /** 제안을 폼에 채운 뒤 부르는 콜백. 부모는 이 값을 비워 다시 마운트돼도 되풀이 채우지 않게 한다. */
  onApplied?: (seq: number) => void;
};

export function EventForm({
  event,
  ops,
  onSave,
  status = '',
  applyValues = null,
  onApplied,
}: Props) {
  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: event.title,
      color: event.color,
      public: event.public,
      purpose: event.purpose,
      retro: event.retro,
      surveySummary: event.surveySummary,
      ops,
    },
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: seq가 바뀔 때만 채운다
  useEffect(() => {
    if (!applyValues) return;
    for (const [key, value] of Object.entries(applyValues.values)) {
      setValue(`public.${key as PublicFieldKey}.value`, value, { shouldDirty: true });
    }
    onApplied?.(applyValues.seq);
  }, [applyValues?.seq, setValue]);

  const submit = handleSubmit(async ({ ops: nextOps, ...values }) => {
    await onSave({ ...event, ...values }, nextOps);
  });

  const urlError = errors.public?.signupUrl?.value?.message ?? errors.public?.root?.message;

  return (
    <form onSubmit={submit} noValidate className="grid gap-10">
      <div className="grid gap-2">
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

      <fieldset className="grid gap-2">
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

      <section aria-labelledby="sec-public" className={SECTION}>
        <h2 id="sec-public">공개 정보</h2>
        <p className="mt-1 text-[13px] text-muted">공개 확정한 항목만 SNS 글에 쓰입니다.</p>
        <div className="mt-4 divide-y divide-line">
          {PUBLIC_FIELD_KEYS.map((key) => {
            const label = PUBLIC_FIELD_LABELS[key];
            const id = `public-${key}`;
            const errorId = `${id}-error`;
            const error = key === 'signupUrl' ? urlError : undefined;
            const Field = LONG_FIELDS.includes(key) ? Textarea : Input;
            return (
              <div
                key={key}
                className="grid gap-2 py-3.5 sm:grid-cols-[120px_1fr_120px] sm:items-start sm:gap-4"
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
      </section>

      <TextSection id="purpose" heading="행사 목적" name="purpose" register={register} />

      <section aria-labelledby="sec-ops" className={SECTION}>
        <h2 id="sec-ops">운영 정보</h2>
        <p className="mt-1 text-[13px] text-muted">SNS 글에 쓰지 않습니다</p>
        <div className="mt-4 divide-y divide-line">
          {(
            [
              ['budget', '예산'],
              ['contacts', '연락처'],
              ['notes', '운영 메모'],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="grid gap-2 py-3.5 sm:grid-cols-[120px_1fr] sm:gap-4">
              <label htmlFor={`ops-${key}`} className="text-[13px] font-semibold sm:pt-2">
                {label}
              </label>
              <Textarea id={`ops-${key}`} {...register(`ops.${key}`)} />
            </div>
          ))}
        </div>
      </section>

      <TextSection id="retro" heading="회고" name="retro" register={register} />
      <TextSection id="survey" heading="만족도 요약" name="surveySummary" register={register} />

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
        <Button type="submit" disabled={isSubmitting}>
          저장
        </Button>
        <p role="status" className="text-[13px] text-muted">
          {status}
        </p>
      </div>
    </form>
  );
}

const SECTION = 'border-t border-line pt-6';

function TextSection({
  id,
  heading,
  name,
  register,
}: {
  id: string;
  heading: string;
  name: 'purpose' | 'retro' | 'surveySummary';
  register: ReturnType<typeof useForm<FormValues>>['register'];
}) {
  return (
    <section aria-labelledby={`sec-${id}`} className={`${SECTION} grid gap-3`}>
      <h2 id={`sec-${id}`}>{heading}</h2>
      <Textarea aria-label={heading} {...register(name)} />
    </section>
  );
}
