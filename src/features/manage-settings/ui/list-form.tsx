'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

type FormValues = { text: string };

/** 한 줄에 하나씩 적은 글을 목록으로. 앞뒤 공백과 중복을 없앤다. */
export const parseLines = (text: string) => [
  ...new Set(
    text
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean),
  ),
];

export type ListLimits = {
  maxItems: number;
  /** 항목 하나의 최대 글자 수. */
  maxLength?: number;
  /** 항목이 올바르지 않으면 이유를 돌려준다. */
  checkItem?: (item: string) => string | undefined;
};

function listSchema({ maxItems, maxLength, checkItem }: ListLimits) {
  return z.object({
    text: z.string().superRefine((text, ctx) => {
      const items = parseLines(text);
      const fail = (message: string) => ctx.addIssue({ code: 'custom', message });
      if (items.length > maxItems)
        return fail(`최대 ${maxItems}개까지 넣을 수 있습니다 (현재 ${items.length}개)`);
      const long = maxLength ? items.find((i) => i.length > maxLength) : undefined;
      if (long) return fail(`항목은 ${maxLength}자까지 넣을 수 있습니다: ${long.slice(0, 20)}…`);
      for (const item of items) {
        const reason = checkItem?.(item);
        if (reason) return fail(`${reason}: ${item}`);
      }
    }),
  });
}

type Props = ListLimits & {
  id: string;
  title: string;
  label: string;
  hint: string;
  values: string[];
  onSave: (values: string[]) => Promise<void> | void;
};

/** 「금지 표현」「소식 출처」가 함께 쓰는 한 줄 한 항목 편집 폼. */
export function ListForm({ id, title, label, hint, values, onSave, ...limits }: Props) {
  const uid = useId();
  const [done, setDone] = useState('');
  // biome-ignore lint/correctness/useExhaustiveDependencies: limits는 상수 모양이라 값으로 비교한다
  const schema = useMemo(
    () => listSchema(limits),
    [limits.maxItems, limits.maxLength, limits.checkItem],
  );
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { text: values.join('\n') },
  });
  // 다른 운영진의 저장이 들어오면 편집 중이 아닐 때만 덮어쓴다.
  useEffect(() => {
    if (!isDirty) reset({ text: values.join('\n') });
  }, [values, isDirty, reset]);

  async function submit({ text }: FormValues) {
    setDone('');
    try {
      const next = parseLines(text);
      await onSave(next);
      reset({ text: next.join('\n') });
      setDone('저장했습니다');
    } catch {
      setError('text', { message: '저장하지 못했습니다. 다시 시도해 주세요' });
    }
  }

  const inputId = `${uid}-text`;
  const errorId = `${uid}-error`;
  return (
    <section aria-labelledby={id} className="grid content-start gap-4">
      <h2 id={id} className="text-base">
        {title}
      </h2>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid gap-2">
        <Label htmlFor={inputId}>{label}</Label>
        <Textarea
          id={inputId}
          rows={5}
          aria-invalid={errors.text ? true : undefined}
          aria-describedby={errors.text ? `${uid}-hint ${errorId}` : `${uid}-hint`}
          {...register('text')}
        />
        <p id={`${uid}-hint`} className="text-[13px] text-muted">
          {hint}
        </p>
        <div role="alert">
          {errors.text && <ErrorText id={errorId}>{errors.text.message}</ErrorText>}
        </div>
        <Button type="submit" className="w-fit" disabled={isSubmitting}>
          저장
        </Button>
        <p role="status" className="text-[13px] text-muted">
          {isDirty ? '' : done}
        </p>
      </form>
    </section>
  );
}
