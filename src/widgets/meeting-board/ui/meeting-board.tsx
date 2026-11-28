'use client';

import { useState } from 'react';
import {
  addBlock,
  type Block,
  type Meeting,
  SECTION_KEYS,
  SECTION_LABELS,
  subscribeBlocks,
  subscribeMeeting,
} from '@/entities/meeting';
import { carryOverTasks, subscribeTasks, type Task } from '@/entities/task';
import { useOperator } from '@/features/auth';
import { BlockEditor, TaskFollowUp } from '@/features/edit-meeting';
import { seoulDate } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';

function FollowUp({ meeting }: { meeting: Meeting }) {
  const tasks = useFirestoreQuery<Task[]>(
    ['tasks', { eventId: meeting.eventId }],
    (onData, onError) => subscribeTasks(meeting.eventId, onData, onError),
  );
  if (tasks.isError) return <p role="alert">할 일을 불러오지 못했습니다.</p>;
  if (tasks.isPending) return <p>불러오는 중입니다.</p>;
  // 이 회의에서 만든 할 일은 지난 회의의 것이 아니다.
  const past = carryOverTasks(tasks.data, meeting.eventId).filter(
    (t) => t.meetingId !== meeting.id,
  );
  return <TaskFollowUp tasks={past} meetingId={meeting.id} />;
}

export function MeetingBoard({ id }: { id: string }) {
  const operator = useOperator();
  const meeting = useFirestoreQuery<Meeting | null>(['meetings', id], (onData, onError) =>
    subscribeMeeting(id, onData, onError),
  );
  const blocks = useFirestoreQuery<Block[]>(['meetings', id, 'blocks'], (onData, onError) =>
    subscribeBlocks(id, onData, onError),
  );

  const [addError, setAddError] = useState('');

  const status = (message: string, alert = false) => (
    <div className="grid gap-4">
      <h1>회의</h1>
      <p role={alert ? 'alert' : undefined}>{message}</p>
    </div>
  );
  if (meeting.isError || blocks.isError) return status('회의를 불러오지 못했습니다.', true);
  if (meeting.isPending || blocks.isPending || operator.status !== 'ok')
    return status('불러오는 중입니다.');
  if (meeting.data === null) return status('회의를 찾을 수 없습니다.');
  const current = meeting.data;
  const { email } = operator;

  return (
    <div className="grid gap-8">
      <h1>{current.title}</h1>
      <p>
        <time dateTime={current.heldAt}>{seoulDate(current.heldAt)}</time>
      </p>
      {addError && <p role="alert">{addError}</p>}
      {SECTION_KEYS.map((key) => (
        <section key={key} aria-labelledby={`sec-${key}`}>
          <h2 id={`sec-${key}`}>{SECTION_LABELS[key]}</h2>
          {key === 'followUp' && <FollowUp meeting={current} />}
          {blocks.data
            .filter((b) => b.section === key)
            .map((b) => (
              <BlockEditor key={b.id} meetingId={id} block={b} email={email} />
            ))}
          <Button
            type="button"
            aria-label={`${SECTION_LABELS[key]} 항목 추가`}
            onClick={() => {
              setAddError('');
              addBlock(id, key, email).catch(() =>
                setAddError('항목을 추가하지 못했습니다. 다시 시도해 주세요.'),
              );
            }}
          >
            항목 추가
          </Button>
        </section>
      ))}
    </div>
  );
}
