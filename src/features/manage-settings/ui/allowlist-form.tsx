'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { canRemoveFromAllowlist, normalizeAllowlist } from '@/entities/settings';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { Textarea } from '@/shared/ui/textarea';

const EMAIL = z.email();
const formSchema = z.object({
  input: z.string().superRefine((v, ctx) => {
    const emails = normalizeAllowlist(v);
    if (emails.length === 0)
      return ctx.addIssue({ code: 'custom', message: '이메일을 입력해 주세요' });
    const bad = emails.filter((e) => !EMAIL.safeParse(e).success);
    if (bad.length > 0)
      ctx.addIssue({ code: 'custom', message: `이메일 형식이 아닙니다: ${bad.join(', ')}` });
  }),
});
type FormValues = z.infer<typeof formSchema>;

type Props = {
  allowlist: string[];
  selfEmail: string;
  onAdd: (emails: string[]) => Promise<void> | void;
  onRemove: (email: string) => Promise<void> | void;
};

/** 설정의 「운영진」. 본인 계정과 마지막 한 명은 삭제할 수 없다. */
export function AllowlistForm({ allowlist, selfEmail, onAdd, onRemove }: Props) {
  const uid = useId();
  const [confirming, setConfirming] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { input: '' } });
  const inputId = `${uid}-input`;
  const errorId = `${uid}-error`;

  async function submit({ input }: FormValues) {
    try {
      await onAdd(normalizeAllowlist(input));
      reset();
    } catch {
      setError('input', { message: '운영진을 추가하지 못했습니다. 다시 시도해 주세요' });
    }
  }

  function cancel(email: string) {
    setConfirming(null);
    // 「삭제」 버튼이 다시 그려진 뒤 포커스를 돌려준다.
    setTimeout(() => document.getElementById(`${uid}-del-${email}`)?.focus(), 0);
  }

  async function remove(email: string) {
    try {
      await onRemove(email);
    } finally {
      setConfirming(null);
    }
  }

  return (
    <section aria-labelledby="sec-allowlist" className="grid gap-4">
      <h2 id="sec-allowlist" className="text-base">
        운영진
      </h2>
      <ul className="grid gap-2">
        {allowlist.map((email) => {
          const removable = canRemoveFromAllowlist(allowlist, email, selfEmail);
          const reasonId = `${uid}-why-${email}`;
          const reason =
            email === selfEmail
              ? '본인 계정은 삭제할 수 없습니다'
              : '마지막 운영진은 삭제할 수 없습니다';
          return (
            <li
              key={email}
              className="flex flex-wrap items-center gap-3 text-sm"
              onKeyDown={(e) => e.key === 'Escape' && confirming === email && cancel(email)}
            >
              <span className="font-mono text-[13px]">{email}</span>
              {confirming === email ? (
                <>
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    autoFocus
                    onClick={() => remove(email)}
                  >
                    정말 삭제
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => cancel(email)}>
                    취소
                  </Button>
                </>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  id={`${uid}-del-${email}`}
                  aria-label={`${email} 삭제`}
                  aria-disabled={!removable || undefined}
                  aria-describedby={removable ? undefined : reasonId}
                  onClick={() => removable && setConfirming(email)}
                >
                  삭제
                </Button>
              )}
              {!removable && (
                <span id={reasonId} className="text-[13px] text-muted">
                  {reason}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <form onSubmit={handleSubmit(submit)} noValidate className="grid max-w-md gap-2">
        <Label htmlFor={inputId}>운영진 이메일 추가</Label>
        <Textarea
          id={inputId}
          rows={2}
          aria-invalid={errors.input ? true : undefined}
          aria-describedby={errors.input ? errorId : undefined}
          {...register('input')}
        />
        <p className="text-[13px] text-muted">
          쉼표나 줄바꿈으로 여러 명을 한 번에 넣을 수 있습니다.
        </p>
        <div role="alert">
          {errors.input && <ErrorText id={errorId}>{errors.input.message}</ErrorText>}
        </div>
        <Button type="submit" className="w-fit" disabled={isSubmitting}>
          추가
        </Button>
      </form>
    </section>
  );
}
