'use client';

import { useState } from 'react';
import { carryTask, setTaskStatus, type Task } from '@/entities/task';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';

type Props = { tasks: Task[]; meetingId: string };

export function TaskFollowUp({ tasks, meetingId }: Props) {
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    setError('');
    try {
      await action();
    } catch {
      setError('할 일을 바꾸지 못했습니다. 다시 시도해 주세요.');
    }
  }

  if (tasks.length === 0) return <p className="text-sm text-muted">넘어온 할 일이 없습니다.</p>;
  return (
    <>
      {error && <ErrorText role="alert">{error}</ErrorText>}
      <ul className="border-b border-line">
        {tasks.map((t) => (
          <li key={t.id} className="flex flex-wrap items-center gap-2 border-t border-line py-3">
            <span className="mr-auto">
              {t.title}
              {t.due && (
                <time dateTime={t.due} className="ml-2 font-mono text-[13px] text-muted">
                  {t.due}
                </time>
              )}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`${t.title} 완료`}
              onClick={() => run(() => setTaskStatus(t.id, 'done'))}
            >
              완료
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`${t.title} 보류`}
              onClick={() => run(() => setTaskStatus(t.id, 'onHold'))}
            >
              보류
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-label={`${t.title} 다음으로 넘기기`}
              onClick={() => run(() => carryTask(t.id, meetingId))}
            >
              다음으로 넘기기
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
