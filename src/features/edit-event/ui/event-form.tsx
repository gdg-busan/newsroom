'use client';

import { zodResolver } from '@hookform/resolvers/zod';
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
import { Input } from '@/shared/ui/input';
import { Textarea } from '@/shared/ui/textarea';

const LONG_FIELDS: PublicFieldKey[] = ['goals', 'audience', 'program', 'speakers'];

const formSchema = z.object({
  title: z.string().trim().min(1, '행사 제목을 입력해 주세요'),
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
};

export function EventForm({ event, ops, onSave }: Props) {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: event.title,
      public: event.public,
      purpose: event.purpose,
      retro: event.retro,
      surveySummary: event.surveySummary,
      ops,
    },
  });

  const submit = handleSubmit(async ({ ops: nextOps, ...values }) => {
    await onSave({ ...event, ...values }, nextOps);
  });

  const urlError = errors.public?.signupUrl?.value?.message ?? errors.public?.root?.message;

  return (
    <form onSubmit={submit} noValidate className="grid gap-8">
      <div className="grid gap-1">
        <label htmlFor="event-title">행사 제목</label>
        <Input
          id="event-title"
          aria-invalid={!!errors.title}
          aria-describedby={errors.title ? 'event-title-error' : undefined}
          {...register('title')}
        />
        {errors.title && <p id="event-title-error">{errors.title.message}</p>}
      </div>

      <section aria-labelledby="sec-public" className="grid gap-4">
        <h2 id="sec-public">공개 정보</h2>
        <p>공개 확정한 항목만 SNS 글에 쓰입니다.</p>
        {PUBLIC_FIELD_KEYS.map((key) => {
          const label = PUBLIC_FIELD_LABELS[key];
          const id = `public-${key}`;
          const errorId = `${id}-error`;
          const error = key === 'signupUrl' ? urlError : undefined;
          const Field = LONG_FIELDS.includes(key) ? Textarea : Input;
          return (
            <div key={key} className="grid gap-1">
              <label htmlFor={id}>{label}</label>
              <Field
                id={id}
                aria-invalid={!!error}
                aria-describedby={error ? errorId : undefined}
                {...register(`public.${key}.value`)}
              />
              {error && <p id={errorId}>{error}</p>}
              <label>
                <input
                  type="checkbox"
                  aria-label={`${label} 공개 확정`}
                  {...register(`public.${key}.confirmed`)}
                />{' '}
                공개 확정
              </label>
            </div>
          );
        })}
      </section>

      <TextSection id="purpose" heading="행사 목적" name="purpose" register={register} />

      <section aria-labelledby="sec-ops" className="grid gap-4">
        <h2 id="sec-ops">운영 정보</h2>
        <p>SNS 글에 쓰지 않습니다</p>
        {(
          [
            ['budget', '예산'],
            ['contacts', '연락처'],
            ['notes', '운영 메모'],
          ] as const
        ).map(([key, label]) => (
          <div key={key} className="grid gap-1">
            <label htmlFor={`ops-${key}`}>{label}</label>
            <Textarea id={`ops-${key}`} {...register(`ops.${key}`)} />
          </div>
        ))}
      </section>

      <TextSection id="retro" heading="회고" name="retro" register={register} />
      <TextSection id="survey" heading="만족도 요약" name="surveySummary" register={register} />

      <div>
        <Button type="submit" disabled={isSubmitting}>
          저장
        </Button>
      </div>
    </form>
  );
}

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
    <section aria-labelledby={`sec-${id}`} className="grid gap-2">
      <h2 id={`sec-${id}`}>{heading}</h2>
      <Textarea aria-label={heading} {...register(name)} />
    </section>
  );
}
