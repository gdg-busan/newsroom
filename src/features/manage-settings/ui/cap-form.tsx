'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { UsageKind } from '@/shared/lib/claude';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
import { useSaveMember } from '@/shared/ui/save-bar';

export const USAGE_KIND_LABELS: Record<UsageKind, string> = {
  extract: '회의 정리',
  eventPost: '행사 글',
  news: '소식 글',
  revise: '글 수정',
  survey: '설문 요약',
};

const MAX_CAP_USD = 1000;

const formSchema = z.object({
  cap: z.coerce
    .number<string>('숫자를 입력해 주세요')
    .positive('0보다 큰 금액을 입력해 주세요')
    .max(MAX_CAP_USD, `월 한도는 ${MAX_CAP_USD}달러까지 정할 수 있습니다`),
});
type FormValues = z.input<typeof formSchema>;

const usd = (n: number) => `$${n.toFixed(2)}`;

type Props = {
  capUsd: number;
  spentUsd: number;
  byKind: Record<UsageKind, number>;
  /** 실패하면 던진다. 저장 바가 실패를 알린다. */
  onSave: (capUsd: number) => Promise<void> | void;
};

/** 설정의 「Claude 사용량」. 월 한도 입력과 이번 달 작업 종류별 합계. */
export function CapForm({ capUsd, spentUsd, byKind, onSave }: Props) {
  const uid = useId();
  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    watch,
    formState: { errors, isDirty },
  } = useForm<FormValues, unknown, z.output<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { cap: String(capUsd) },
  });
  useEffect(() => {
    if (!isDirty) reset({ cap: String(capUsd) });
  }, [capUsd, isDirty, reset]);

  const submit = async () => {
    let ok = false;
    await handleSubmit(async ({ cap }) => {
      await onSave(cap);
      reset({ cap: String(cap) });
      ok = true;
    })();
    return ok;
  };
  useSaveMember({
    id: 'monthly-cap',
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
    focusInvalid: () => setFocus('cap'),
  });

  const draft = Number(watch('cap'));
  const belowSpent = Number.isFinite(draft) && draft > 0 && draft < spentUsd;
  const inputId = `${uid}-cap`;
  const errorId = `${uid}-error`;
  return (
    <Panel title="Claude 사용량" titleId="sec-usage" level={3}>
      <div className="grid gap-4">
        {/* 저장은 저장 바가 한다. */}
        <form onSubmit={(e) => e.preventDefault()} noValidate className="grid max-w-3xl gap-2">
          <Label htmlFor={inputId}>월 한도(USD)</Label>
          <Input
            id={inputId}
            type="number"
            inputMode="decimal"
            step="any"
            className="max-w-40"
            aria-invalid={errors.cap ? true : undefined}
            aria-describedby={errors.cap ? `${uid}-hint ${errorId}` : `${uid}-hint`}
            {...register('cap')}
          />
          <p id={`${uid}-hint`} className="text-[13px] text-muted">
            이번 달 사용 금액이 한도의 80%를 넘으면 기술 소식 생성이 멈춥니다.
          </p>
          <div role="alert">
            {errors.cap && <ErrorText id={errorId}>{errors.cap.message}</ErrorText>}
          </div>
          <p role="status" className="text-[13px] text-muted">
            {belowSpent
              ? `입력한 한도가 이번 달 사용 금액(${usd(spentUsd)})보다 낮습니다. 저장하면 글 생성이 바로 멈춥니다.`
              : ''}
          </p>
        </form>
        <p className="text-sm">
          이번 달 사용 금액 <span className="font-semibold">{usd(spentUsd)}</span> / 한도{' '}
          {usd(capUsd)}
        </p>
        <table className="w-full max-w-3xl text-sm">
          <caption className="pb-2 text-left text-[13px] text-muted">
            이번 달 작업 종류별 사용 금액
          </caption>
          <thead>
            <tr className="border-b border-line text-left">
              <th scope="col" className="py-1.5 font-semibold">
                작업 종류
              </th>
              <th scope="col" className="py-1.5 text-right font-semibold">
                금액
              </th>
            </tr>
          </thead>
          <tbody>
            {(Object.keys(USAGE_KIND_LABELS) as UsageKind[]).map((k) => (
              <tr key={k} className="border-b border-line">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {USAGE_KIND_LABELS[k]}
                </th>
                <td className="py-1.5 text-right font-mono">{usd(byKind[k])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
