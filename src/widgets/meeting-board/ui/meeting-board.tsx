'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';
import { type Event, getEvent, PUBLIC_FIELD_KEYS, subscribeEvent } from '@/entities/event';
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
import { saveEvent } from '@/features/edit-event';
import { BlockEditor, TaskFollowUp } from '@/features/edit-meeting';
import { ExtractionPanel, type FieldProposal } from '@/features/extract-meeting';
import { deleteMeetingRequest, InviteStatus } from '@/features/schedule-meeting';
import { seoulDateLine, seoulTime } from '@/shared/lib/date';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { EmptyState } from '@/shared/ui/empty-state';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';

function FollowUp({ meeting }: { meeting: Meeting }) {
  const tasks = useFirestoreQuery<Task[]>(
    ['tasks', { eventId: meeting.eventId }],
    (onData, onError) => subscribeTasks(meeting.eventId, onData, onError),
  );
  if (tasks.isError) return <ErrorText role="alert">할 일을 불러오지 못했습니다.</ErrorText>;
  if (tasks.isPending) return <Skeleton lines={2} label="할 일을 불러오는 중입니다" />;
  // 이 회의에서 만든 할 일은 지난 회의의 것이 아니다.
  const past = carryOverTasks(tasks.data, meeting.eventId).filter(
    (t) => t.meetingId !== meeting.id,
  );
  return <TaskFollowUp tasks={past} meetingId={meeting.id} />;
}

function Extraction({
  meeting,
  email,
  getIdToken,
}: {
  meeting: Meeting;
  email: string;
  getIdToken: () => Promise<string>;
}) {
  const { eventId } = meeting;
  const event = useFirestoreQuery<Event | null>(['events', eventId], (onData, onError) => {
    if (eventId === null) {
      onData(null);
      return () => undefined;
    }
    return subscribeEvent(eventId, onData, onError);
  });
  // 제안은 값만 바꾼다. 확정 여부는 운영진이 행사 화면에서 정한다.
  async function apply(proposals: FieldProposal[]) {
    if (eventId === null) throw new Error('행사가 없습니다');
    // 정리 요청이 길어 구독 스냅샷이 낡았을 수 있으므로 저장 직전에 다시 읽는다.
    const prev = await getEvent(eventId);
    if (!prev) throw new Error('행사를 불러오지 못했습니다');
    const next = structuredClone(prev);
    for (const p of proposals) next.public[p.key].value = p.value;
    return saveEvent(prev, next);
  }
  const confirmedKeys = event.data
    ? PUBLIC_FIELD_KEYS.filter((k) => event.data?.public[k].confirmed)
    : [];
  return (
    <ExtractionPanel
      meetingId={meeting.id}
      eventId={eventId}
      email={email}
      getIdToken={getIdToken}
      confirmedKeys={confirmedKeys}
      onApplyProposals={apply}
    />
  );
}

export function MeetingBoard({ id }: { id: string }) {
  const operator = useOperator();
  const meeting = useFirestoreQuery<Meeting | null>(['meetings', id], (onData, onError) =>
    subscribeMeeting(id, onData, onError),
  );
  const blocks = useFirestoreQuery<Block[]>(['meetings', id, 'blocks'], (onData, onError) =>
    subscribeBlocks(id, onData, onError),
  );

  const router = useRouter();
  const [addError, setAddError] = useState('');
  const [deleteError, setDeleteError] = useState('');

  const frame = (body: ReactNode) => (
    <div className="grid max-w-xl gap-4">
      <h1>회의</h1>
      {body}
    </div>
  );
  if (meeting.isError || blocks.isError)
    return frame(
      <ErrorState title="회의를 불러오지 못했습니다." onRetry={() => window.location.reload()} />,
    );
  if (meeting.isPending || blocks.isPending || operator.status !== 'ok')
    return frame(<Skeleton lines={6} />);
  if (meeting.data === null)
    return frame(
      <EmptyState
        title="회의를 찾을 수 없습니다."
        description="지워졌거나 주소가 바뀐 회의일 수 있습니다."
        action={<Link href="/meetings">회의 목록으로 가기</Link>}
      />,
    );
  const current = meeting.data;
  const { email } = operator;

  return (
    <div className="grid max-w-3xl gap-10">
      <div className="grid gap-1">
        <p className="font-mono text-[13px] text-muted">
          <time dateTime={current.heldAt}>
            {seoulDateLine(new Date(current.heldAt))} {seoulTime(current.heldAt)}
          </time>
        </p>
        <h1>{current.title}</h1>
        <InviteStatus meeting={current} />
      </div>
      {addError && <ErrorText role="alert">{addError}</ErrorText>}
      {SECTION_KEYS.map((key) => (
        <section
          key={key}
          aria-labelledby={`sec-${key}`}
          className="grid gap-3 border-t border-line pt-6"
        >
          <h2 id={`sec-${key}`}>{SECTION_LABELS[key]}</h2>
          {key === 'followUp' && <FollowUp meeting={current} />}
          {blocks.data
            .filter((b) => b.section === key)
            .map((b) => (
              <BlockEditor key={b.id} meetingId={id} block={b} email={email} />
            ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="w-fit"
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
      <Extraction meeting={current} email={email} getIdToken={operator.getIdToken} />
      <section
        aria-labelledby="sec-delete"
        className="grid justify-items-start gap-2 border-t border-line pt-6"
      >
        <h2 id="sec-delete">회의 삭제</h2>
        {current.calendar?.status === 'created' && (
          <p className="text-sm text-muted">참석자에게 취소 메일이 갑니다.</p>
        )}
        <ConfirmAction
          label="회의 삭제"
          confirmLabel="정말 삭제"
          size="default"
          onConfirm={async () => {
            setDeleteError('');
            try {
              await deleteMeetingRequest(id);
              router.push('/meetings');
            } catch (e) {
              setDeleteError(
                e instanceof Error ? e.message : '삭제하지 못했습니다. 다시 시도해 주세요.',
              );
            }
          }}
        />
        <div role="alert">{deleteError && <ErrorText>{deleteError}</ErrorText>}</div>
      </section>
    </div>
  );
}
