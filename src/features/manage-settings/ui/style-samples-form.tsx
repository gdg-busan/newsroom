'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { type StyleSample, styleSampleSchema } from '@/entities/style-sample';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Textarea } from '@/shared/ui/textarea';

const CHANNEL_LABELS = { instagram: 'Instagram', threads: 'Threads' } as const;

const formSchema = z.object({
  channel: styleSampleSchema.shape.channel,
  text: z.string().trim().min(1, '본문을 붙여 넣어 주세요'),
});
type FormValues = z.infer<typeof formSchema>;

type Props = {
  samples: StyleSample[];
  onAdd: (sample: Omit<StyleSample, 'id'>) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
};

/** 설정의 「문체 샘플」. 채널을 고르고 예전 글 본문을 붙여 넣는다. */
export function StyleSamplesForm({ samples, onAdd, onDelete }: Props) {
  const uid = useId();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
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

  const textId = `${uid}-text`;
  const errorId = `${uid}-error`;
  return (
    <section aria-labelledby="sec-samples" className="grid gap-4">
      <h2 id="sec-samples" className="text-base">
        문체 샘플
      </h2>
      {samples.length === 0 ? (
        <p className="text-sm text-muted">등록한 샘플이 없습니다.</p>
      ) : (
        <ul className="grid gap-3">
          {samples.map((s) => (
            <li key={s.id} className="grid gap-1.5 border-t border-line pt-3">
              <p className="text-[13px] font-semibold">{CHANNEL_LABELS[s.channel]}</p>
              <p className="max-w-prose whitespace-pre-wrap text-sm">{s.text}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit"
                aria-label={`${CHANNEL_LABELS[s.channel]} 샘플 삭제: ${s.text.slice(0, 20)}`}
                onClick={() => onDelete(s.id)}
              >
                삭제
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={handleSubmit(submit)} noValidate className="grid max-w-md gap-2">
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
        <Label htmlFor={textId}>샘플 본문</Label>
        <Textarea
          id={textId}
          rows={5}
          aria-invalid={errors.text ? true : undefined}
          aria-describedby={errors.text ? errorId : undefined}
          {...register('text')}
        />
        <div role="alert">
          {errors.text && <ErrorText id={errorId}>{errors.text.message}</ErrorText>}
        </div>
        <Button type="submit" className="w-fit" disabled={isSubmitting}>
          샘플 추가
        </Button>
      </form>
    </section>
  );
}
