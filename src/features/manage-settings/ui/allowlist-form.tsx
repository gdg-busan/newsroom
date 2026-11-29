'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { canRemoveFromAllowlist, normalizeAllowlist } from '@/entities/settings';
import { Button } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { ErrorText } from '@/shared/ui/error-text';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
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

  return (
    <Panel title="운영진" titleId="sec-allowlist" level={3}>
      <div className="grid gap-4">
        <ul className="border-b border-line">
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
                className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-2 text-sm"
              >
                <span className="min-w-0 break-all font-mono text-[13px]">{email}</span>
                <span className="flex flex-wrap items-center gap-3">
                  {!removable && (
                    <span id={reasonId} className="text-[13px] text-muted">
                      {reason}
                    </span>
                  )}
                  <ConfirmAction
                    label="삭제"
                    triggerLabel={`${email} 삭제`}
                    blockedBy={removable ? undefined : reasonId}
                    onConfirm={() => onRemove(email)}
                  />
                </span>
              </li>
            );
          })}
        </ul>
        <form onSubmit={handleSubmit(submit)} noValidate className="grid gap-2">
          <Label htmlFor={inputId}>운영진 이메일 추가</Label>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
            <Textarea
              id={inputId}
              rows={1}
              className="min-h-9"
              aria-invalid={errors.input ? true : undefined}
              aria-describedby={errors.input ? `${uid}-hint ${errorId}` : `${uid}-hint`}
              {...register('input')}
            />
            <Button type="submit" className="w-fit" disabled={isSubmitting}>
              추가
            </Button>
          </div>
          <p id={`${uid}-hint`} className="text-[13px] text-muted">
            쉼표나 줄바꿈으로 여러 명을 한 번에 넣을 수 있습니다.
          </p>
          <div role="alert">
            {errors.input && <ErrorText id={errorId}>{errors.input.message}</ErrorText>}
          </div>
        </form>
      </div>
    </Panel>
  );
}
