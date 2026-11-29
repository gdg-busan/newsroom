'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { type StyleSample, styleSampleSchema } from '@/entities/style-sample';
import { Button } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Textarea } from '@/shared/ui/textarea';

const CHANNEL_LABELS = { instagram: 'Instagram', threads: 'Threads' } as const;

const makeSchema = (maxChars: number) =>
  z.object({
    channel: styleSampleSchema.shape.channel,
    text: z
      .string()
      .trim()
      .min(1, '본문을 붙여 넣어 주세요')
      .max(maxChars, `본문은 ${maxChars}자까지 넣을 수 있습니다`),
  });
type FormValues = z.infer<ReturnType<typeof makeSchema>>;

type Props = {
  samples: StyleSample[];
  /** 설정의 `styleSampleMaxChars`. */
  maxChars: number;
  onAdd: (sample: Pick<StyleSample, 'channel' | 'text'>) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
};

/** 설정의 「문체 샘플」. 채널을 고르고 예전 글 본문을 붙여 넣는다. */
export function StyleSamplesForm({ samples, maxChars, onAdd, onDelete }: Props) {
  const uid = useId();
  const schema = useMemo(() => makeSchema(maxChars), [maxChars]);
  const [failed, setFailed] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const {
    register,
    control,
    watch,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { channel: 'instagram', text: '' },
  });

  async function submit(v: FormValues) {
    try {
      await onAdd(v);
      reset({ channel: v.channel, text: '' });
    } catch {
      setError('text', { message: '샘플을 저장하지 못했습니다. 다시 시도해 주세요' });
    }
  }

  async function remove(id: string) {
    setFailed(null);
    try {
      await onDelete(id);
    } catch {
      setFailed(id);
    }
  }

  const length = watch('text').length;
  const textId = `${uid}-text`;
  const errorId = `${uid}-error`;
  return (
    <Panel title="문체 샘플" titleId="sec-samples" level={3}>
      <div className="grid gap-4">
        {samples.length === 0 ? (
          <p className="text-sm text-muted">등록한 샘플이 없습니다.</p>
        ) : (
          <ul className="border-b border-line">
            {samples.map((s) => (
              <li
                key={s.id}
                className="grid gap-x-4 gap-y-1.5 border-t border-line py-2.5 sm:grid-cols-[6rem_minmax(0,1fr)_auto] sm:items-start"
              >
                <p className="text-[13px] font-semibold sm:pt-1">{CHANNEL_LABELS[s.channel]}</p>
                {/* 긴 샘플은 두 줄까지만 보이고 「전체 보기」로 한 개씩 펼친다. */}
                <div className="grid justify-items-start gap-1">
                  <p
                    id={`${uid}-sample-${s.id}`}
                    className={`whitespace-pre-wrap text-sm sm:pt-1 ${open === s.id ? '' : 'line-clamp-2'}`}
                  >
                    {s.text}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    aria-expanded={open === s.id}
                    aria-controls={`${uid}-sample-${s.id}`}
                    onClick={() => setOpen(open === s.id ? null : s.id)}
                  >
                    {open === s.id ? '접기' : '전체 보기'}
                  </Button>
                </div>
                <div className="grid justify-items-start gap-1 sm:justify-items-end">
                  <ConfirmAction
                    label="삭제"
                    triggerLabel={`${CHANNEL_LABELS[s.channel]} 샘플 삭제: ${s.text.slice(0, 20)}`}
                    onConfirm={() => remove(s.id)}
                  />
                  <div role="alert">
                    {failed === s.id && (
                      <ErrorText>샘플을 삭제하지 못했습니다. 다시 시도해 주세요</ErrorText>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={handleSubmit(submit)} noValidate className="grid gap-2">
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <div className="grid content-start gap-2">
              <Label htmlFor={`${uid}-channel`}>채널</Label>
              <Controller
                control={control}
                name="channel"
                render={({ field }) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id={`${uid}-channel`}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(CHANNEL_LABELS).map(([k, label]) => (
                        <SelectItem key={k} value={k}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={textId}>샘플 본문</Label>
              <Textarea
                id={textId}
                rows={3}
                aria-invalid={errors.text ? true : undefined}
                aria-describedby={errors.text ? `${textId}-count ${errorId}` : `${textId}-count`}
                {...register('text')}
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            <p id={`${textId}-count`} className="font-mono text-[13px] text-muted">
              {length} / {maxChars}자
            </p>
            <Button type="submit" disabled={isSubmitting}>
              샘플 추가
            </Button>
          </div>
          <div role="alert">
            {errors.text && <ErrorText id={errorId}>{errors.text.message}</ErrorText>}
          </div>
        </form>
      </div>
    </Panel>
  );
}
