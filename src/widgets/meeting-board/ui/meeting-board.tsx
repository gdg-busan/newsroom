'use client';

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

  if (meeting.isError || blocks.isError) return <p role="alert">회의를 불러오지 못했습니다.</p>;
  if (meeting.isPending || blocks.isPending || operator.status !== 'ok')
    return <p>불러오는 중입니다.</p>;
  if (meeting.data === null) return <p>회의를 찾을 수 없습니다.</p>;
  const current = meeting.data;
  const { email } = operator;

  return (
    <div className="grid gap-8">
      <h1>{current.title}</h1>
      <p>
        <time dateTime={current.heldAt}>{seoulDate(current.heldAt)}</time>
      </p>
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
            onClick={() => addBlock(id, key, email)}
          >
            항목 추가
          </Button>
        </section>
      ))}
    </div>
  );
}
