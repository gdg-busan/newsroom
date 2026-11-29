'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { CircleDashed } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  CARD_THEME_LABELS,
  CARD_THEMES,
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
import { Panel } from '@/shared/ui/panel';
import { useSaveMember, useSaveStatus } from '@/shared/ui/save-bar';
import { Tag } from '@/shared/ui/tag';
import { Textarea } from '@/shared/ui/textarea';
import { countConfirmed } from '../model/count-confirmed';

const LONG_FIELDS: PublicFieldKey[] = ['goals', 'audience', 'program', 'speakers'];
/** 날짜는 날짜 입력(`YYYY-MM-DD`), 시작 시각은 시각 입력(`HH:mm`)으로 받는다. */
const FORMATTED_FIELDS: Partial<
  Record<PublicFieldKey, { type: 'date' | 'time'; pattern: RegExp }>
> = {
  date: { type: 'date', pattern: /^\d{4}-\d{2}-\d{2}$/ },
  signupOpens: { type: 'date', pattern: /^\d{4}-\d{2}-\d{2}$/ },
  signupCloses: { type: 'date', pattern: /^\d{4}-\d{2}-\d{2}$/ },
  startTime: { type: 'time', pattern: /^\d{2}:\d{2}$/ },
};
/** 날짜·시각 입력이 보일 수 없는 저장값(예: `2026.12.12`). 빈 값은 해당하지 않는다. */
const isMalformed = (key: PublicFieldKey, value: string) => {
  const format = FORMATTED_FIELDS[key];
  return !!format && value !== '' && !format.pattern.test(value);
};

const formSchema = z.object({
  title: z.string().trim().min(1, '행사 제목을 입력해 주세요'),
  color: z.enum(EVENT_COLORS),
  cardTheme: z.enum(CARD_THEMES),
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
  overview: ['title', 'color', 'cardTheme', 'public', 'purpose'],
  ops: ['ops'],
  retro: ['retro', 'surveySummary', 'review'],
} as const satisfies Record<EventFormSection, readonly (keyof FormValues)[]>;
const SECTION_SCHEMAS = {
  overview: formSchema.pick({
    title: true,
    color: true,
    cardTheme: true,
    public: true,
    purpose: true,
  }),
  ops: formSchema.pick({ ops: true }),
  retro: formSchema.pick({ retro: true, surveySummary: true, review: true }),
};
/** 구역이 돌려주는 값. 「운영」만 `ops`를 담는다. */
export type EventFormPatch = Partial<FormValues>;

type Props = {
  section: EventFormSection;
  event: Event;
  ops: EventOps;
  /** 저장한다. 돌려준 문자열(예: 재확인 건수)은 저장 바 안내로 보인다. 실패하면 던진다. */
  onSave: (patch: EventFormPatch) => Promise<string | undefined>;
  /** `seq`가 바뀔 때 공개 정보 값(확정 여부는 그대로)을 폼에 채운다. 저장은 하지 않는다. */
  applyValues?: { seq: number; values: Partial<Record<PublicFieldKey, string>> } | null;
  /** 제안을 폼에 채운 뒤 부르는 콜백. 부모는 이 값을 비워 다시 마운트돼도 되풀이 채우지 않게 한다. */
  onApplied?: (seq: number) => void;
  /** 「후기 재료」 구역에서 링크 아래에 끼워 넣는 칸. 폼의 시트 링크와 요약 입력칸 채우기를 받는다. */
  extra?: (api: { sheetUrl: string; applySummary: (text: string) => void }) => ReactNode;
};

const labelClass = 'text-sm font-medium';

export function EventForm({
  section,
  event,
  ops,
  onSave,
  applyValues = null,
  onApplied,
  extra,
}: Props) {
  const fields = SECTION_FIELDS[section];
  const { setNotice } = useSaveStatus();
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    getValues,
    reset,
    setFocus,
    formState: { errors, isDirty, dirtyFields },
  } = useForm<FormValues>({
    // 다른 구역의 값(예: 비어 있는 제목)이 이 구역의 저장을 막지 않게 자기 필드만 검사한다.
    resolver: zodResolver(SECTION_SCHEMAS[section] as unknown as typeof formSchema),
    defaultValues: {
      title: event.title,
      color: event.color,
      cardTheme: event.cardTheme,
      // 형식이 다른 날짜·시각은 입력이 그릴 수 없으므로 빈 값으로 두고, 건드리지 않으면 저장 때 되살린다.
      public: Object.fromEntries(
        PUBLIC_FIELD_KEYS.map((k) => {
          const field = event.public[k];
          return [k, isMalformed(k, field.value) ? { ...field, value: '' } : field];
        }),
      ) as Event['public'],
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

  /** 건드리지 않은 형식이 다른 저장값이면 `true`. 그 값은 화면에 비어 보여도 저장할 때 그대로 남는다. */
  const keepsStored = (key: PublicFieldKey) =>
    isMalformed(key, event.public[key].value) && !dirtyFields.public?.[key]?.value;

  const submit = async () => {
    let ok = false;
    await handleSubmit(async (values) => {
      const patch = Object.fromEntries(fields.map((f) => [f, values[f]])) as EventFormPatch;
      if (patch.public) {
        patch.public = Object.fromEntries(
          PUBLIC_FIELD_KEYS.map((k) => {
            const field = values.public[k];
            return [k, keepsStored(k) ? { ...field, value: event.public[k].value } : field];
          }),
        ) as Event['public'];
      }
      const notice = await onSave(patch);
      if (notice) setNotice(notice);
      // 검사기는 이 구역 값만 돌려주므로 폼 전체 값으로 새 기준을 잡는다.
      reset(getValues());
      ok = true;
    })();
    return ok;
  };
  useSaveMember({
    id: section,
    isDirty,
    submit,
    reset: () => reset(),
    // `trigger()`는 제출로 치지 않아 고친 값을 다시 검사하지 않는다. 제출 경로로 검사해 onChange 재검사를 켠다.
    validate: async () => {
      let ok = false;
      await handleSubmit(() => {
        ok = true;
      })();
      return ok;
    },
    // 렌더 전이라 오류 상태 대신 같은 검사기로 첫 오류 필드를 다시 찾는다.
    focusInvalid: () => {
      const issue = SECTION_SCHEMAS[section].safeParse(getValues()).error?.issues[0];
      if (issue) setFocus(issue.path.join('.') as Parameters<typeof setFocus>[0]);
    },
  });

  const urlError = errors.public?.signupUrl?.value?.message ?? errors.public?.root?.message;
  const pub = watch('public');
  const { confirmed, total } = countConfirmed(pub);
  const setConfirmed = (key: PublicFieldKey, value: boolean) =>
    setValue(`public.${key}.confirmed`, value, { shouldDirty: true });
  const confirmFilled = () => {
    for (const key of PUBLIC_FIELD_KEYS) {
      if (!pub[key].confirmed && (pub[key].value.trim() !== '' || keepsStored(key)))
        setConfirmed(key, true);
    }
  };

  return (
    <form
      // 저장은 저장 바가 구역을 묶어 한다. 입력칸의 Enter로 이 구역만 따로 저장하지 않는다.
      onSubmit={(e) => e.preventDefault()}
      noValidate
      className="grid gap-6"
    >
      {section === 'overview' && (
        <>
          <Panel title="기본 정보">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="grid content-start gap-2">
                <label htmlFor="event-title" className={labelClass}>
                  행사 제목
                </label>
                <Input
                  id="event-title"
                  aria-invalid={!!errors.title}
                  aria-describedby={errors.title ? 'event-title-error' : undefined}
                  {...register('title')}
                />
                {errors.title && (
                  <ErrorText id="event-title-error">{errors.title.message}</ErrorText>
                )}
              </div>
              <fieldset className="grid content-start gap-2">
                <legend className={`mb-2 ${labelClass}`}>행사 색</legend>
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
              <fieldset className="grid content-start gap-2">
                <legend className={`mb-2 ${labelClass}`}>카드 테마</legend>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                  {CARD_THEMES.map((theme) => (
                    <label key={theme} className="flex cursor-pointer items-center gap-2 text-sm">
                      <input
                        type="radio"
                        value={theme}
                        className="size-[18px] accent-ink"
                        {...register('cardTheme')}
                      />
                      {CARD_THEME_LABELS[theme]}
                    </label>
                  ))}
                </div>
              </fieldset>
            </div>
          </Panel>

          <Panel
            title="공개 정보"
            description="확정한 항목만 SNS 글에 씁니다."
            actions={
              <>
                <span className="text-sm text-muted tabular-nums">{`확정 ${confirmed} / ${total}`}</span>
                <Button type="button" variant="outline" size="sm" onClick={confirmFilled}>
                  채운 항목 모두 확정
                </Button>
              </>
            }
          >
            <div className="grid gap-4 md:grid-cols-2">
              {PUBLIC_FIELD_KEYS.map((key) => {
                const label = PUBLIC_FIELD_LABELS[key];
                const id = `public-${key}`;
                const errorId = `${id}-error`;
                const tagId = `${id}-unconfirmed`;
                const helpId = `${id}-help`;
                const error = key === 'signupUrl' ? urlError : undefined;
                const format = FORMATTED_FIELDS[key];
                const isConfirmed = pub[key].confirmed;
                const stored = keepsStored(key);
                const Field = LONG_FIELDS.includes(key) ? Textarea : Input;
                const describedBy = [!isConfirmed && tagId, stored && helpId, error && errorId]
                  .filter(Boolean)
                  .join(' ');
                return (
                  <div key={key} className="grid content-start gap-2">
                    <div className="flex min-h-6 flex-wrap items-center gap-2">
                      <label htmlFor={id} className={labelClass}>
                        {label}
                      </label>
                      {!isConfirmed && (
                        <span id={tagId}>
                          <Tag icon={CircleDashed} label="미확정" />
                        </span>
                      )}
                      <span className="ml-auto">
                        {isConfirmed ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="text-muted"
                            onClick={() => setConfirmed(key, false)}
                          >
                            <span className="sr-only">{label}</span> 확정 취소
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => setConfirmed(key, true)}
                          >
                            <span className="sr-only">{label}</span> 확정
                          </Button>
                        )}
                      </span>
                    </div>
                    <Field
                      id={id}
                      {...(format && { type: format.type })}
                      {...(format?.type === 'time' && { step: 300 })}
                      aria-invalid={!!error}
                      aria-describedby={describedBy || undefined}
                      {...register(`public.${key}.value`)}
                    />
                    {stored && (
                      <p id={helpId} className="text-[13px] leading-5 text-muted">
                        {`저장된 값 「${event.public[key].value}」은 형식이 달라 비어 보입니다. 다시 입력해 주세요`}
                      </p>
                    )}
                    {error && <ErrorText id={errorId}>{error}</ErrorText>}
                  </div>
                );
              })}
            </div>
          </Panel>

          <Panel
            title="행사 목적"
            titleId="event-purpose-title"
            description="운영진만 봅니다. SNS 글에는 쓰지 않습니다."
          >
            <Textarea
              id="event-purpose"
              aria-labelledby="event-purpose-title"
              {...register('purpose')}
            />
          </Panel>
        </>
      )}

      {section === 'ops' && (
        <Panel title="운영 정보" description="SNS 글에 쓰지 않습니다">
          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                ['budget', '예산'],
                ['contacts', '연락처'],
                ['notes', '운영 메모'],
              ] as const
            ).map(([key, label]) => (
              <div key={key} className="grid content-start gap-2">
                <label htmlFor={`ops-${key}`} className={labelClass}>
                  {label}
                </label>
                <Textarea id={`ops-${key}`} {...register(`ops.${key}`)} />
              </div>
            ))}
          </div>
        </Panel>
      )}

      {section === 'retro' && (
        <>
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ['albumUrl', '구글 포토 앨범 링크'],
                ['sheetUrl', '설문 시트 링크'],
              ] as const
            ).map(([key, label]) => {
              const error = errors.review?.[key]?.message;
              return (
                <div key={key} className="grid content-start gap-2">
                  <label htmlFor={`review-${key}`} className={labelClass}>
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
          <div className="grid gap-4 md:grid-cols-2">
            {(
              [
                ['retro', '회고'],
                ['surveySummary', '만족도 요약'],
              ] as const
            ).map(([name, label]) => (
              <div key={name} className="grid content-start gap-2">
                <label htmlFor={`event-${name}`} className={labelClass}>
                  {label}
                </label>
                <Textarea id={`event-${name}`} rows={6} {...register(name)} />
              </div>
            ))}
          </div>
        </>
      )}
    </form>
  );
}
