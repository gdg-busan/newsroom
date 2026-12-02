'use client';

import Link from 'next/link';
import { type FormEvent, useState } from 'react';
import type { Event } from '@/entities/event';
import {
  EVENT_STAGES,
  type EventStage,
  isMemoKind,
  NEWS_TOPIC_MAX,
  POST_KIND_LABELS,
  POST_KINDS,
  type Post,
  type PostKind,
  STAGE_LABELS,
  type StandaloneKind,
} from '@/entities/post';
import { seoulDateTimeToIso } from '@/shared/lib/date';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Textarea } from '@/shared/ui/textarea';

export type NewPostRequest =
  | { eventId: string; stage: EventStage; onlyIfMissing: true; instruction?: string }
  | {
      kind: StandaloneKind;
      memo?: string;
      instruction?: string;
      desiredAt?: string;
      topic?: string;
    };

const KIND_HELP: Record<PostKind, string> = {
  event: '행사의 공개 확정 정보로 단계에 맞는 글을 씁니다.',
  news: '주제를 적으면 그 주제로 검색해 씁니다. 비워 두면 허용한 공식 블로그에서 최근 기술 소식 하나를 골라 씁니다.',
  recruit: '메모에 적은 모집 내용만 씁니다.',
  teamIntro: '소개할 사람이 직접 준 내용만 씁니다. 메모에 없는 연락처·회사는 쓰지 않습니다.',
  notice: '메모에 적은 사실만 씁니다.',
};

/**
 * 「새 글」 입력. 종류 → (행사 글이면 행사·단계 / 일반 글이면 메모(기술 소식은 주제)·추가 지시·희망 시각) → 「AI로 쓰기」.
 * 메모·추가 지시 한도는 서버 검증과 같은 설정 값(`effectiveLimits`)을 받는다.
 */
export function NewPostForm({
  events,
  posts,
  memoMaxChars,
  instructionMaxChars,
  pending,
  error,
  onSubmit,
}: {
  events: Event[];
  /** 행사·단계마다 글은 하나다. 이미 있으면 새로 만들지 않고 그 글로 안내한다. */
  posts: Post[];
  memoMaxChars: number;
  instructionMaxChars: number;
  pending: boolean;
  error?: string;
  onSubmit: (request: NewPostRequest) => void;
}) {
  const [kind, setKind] = useState<PostKind>('notice');
  const [eventId, setEventId] = useState('');
  const [stage, setStage] = useState<EventStage>('recruitOpen');
  const [memo, setMemo] = useState('');
  const [topic, setTopic] = useState('');
  const [instruction, setInstruction] = useState('');
  const [desiredAt, setDesiredAt] = useState('');
  const [invalid, setInvalid] = useState<Record<string, string>>({});

  const existing =
    kind === 'event' && eventId
      ? posts.find((p) => p.eventId === eventId && p.stage === stage)
      : undefined;

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const errors: Record<string, string> = {};
    if (kind === 'event' && !eventId) errors.event = '행사를 골라 주세요';
    if (isMemoKind(kind) && !memo.trim()) errors.memo = '메모를 써 주세요';
    if (isMemoKind(kind) && memo.length > memoMaxChars)
      errors.memo = `메모는 ${memoMaxChars.toLocaleString()}자 이하로 써 주세요`;
    if (kind === 'news' && topic.trim().length > NEWS_TOPIC_MAX)
      errors.topic = `주제는 ${NEWS_TOPIC_MAX.toLocaleString()}자 이하로 써 주세요`;
    if (instruction.length > instructionMaxChars)
      errors.instruction = `추가 지시는 ${instructionMaxChars.toLocaleString()}자 이하로 써 주세요`;
    setInvalid(errors);
    if (Object.keys(errors).length || existing) return;

    const extra = instruction.trim() ? { instruction: instruction.trim() } : {};
    if (kind === 'event') return onSubmit({ eventId, stage, onlyIfMissing: true, ...extra });
    const [date, time] = desiredAt.split('T');
    onSubmit({
      kind,
      ...(isMemoKind(kind) && { memo }),
      ...(kind === 'news' && topic.trim() && { topic: topic.trim() }),
      ...extra,
      ...(desiredAt && { desiredAt: seoulDateTimeToIso(date, time) }),
    });
  }

  const errorProps = (key: string) =>
    invalid[key]
      ? { 'aria-invalid': true, 'aria-describedby': `new-post-${key}-error` }
      : { 'aria-invalid': false };
  const errorText = (key: string) =>
    invalid[key] && (
      <ErrorText id={`new-post-${key}-error`} role="alert">
        {invalid[key]}
      </ErrorText>
    );

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-[13px] font-semibold">종류</legend>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {POST_KINDS.map((k) => (
            <label
              key={k}
              className="grid cursor-pointer grid-cols-[auto_1fr] items-start gap-x-2.5 gap-y-1 rounded-[4px] border border-border bg-sheet p-3.5 transition-colors duration-100 hover:bg-paper has-checked:border-2 has-checked:border-ink has-checked:p-[13px] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-focus"
            >
              <input
                type="radio"
                name="kind"
                value={k}
                checked={kind === k}
                onChange={() => setKind(k)}
                aria-describedby={`kind-help-${k}`}
                className="mt-1 accent-ink focus-visible:outline-none"
              />
              <span className="text-[15px] font-semibold">{POST_KIND_LABELS[k]}</span>
              <span id={`kind-help-${k}`} className="col-start-2 text-[13px] text-muted">
                {KIND_HELP[k]}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {kind === 'event' &&
        (events.length === 0 ? (
          <p className="text-sm text-muted">
            아직 행사가 없습니다. <Link href="/events">행사</Link>에서 먼저 만들어 주세요.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="new-post-event">행사</Label>
              <Select value={eventId} onValueChange={setEventId}>
                <SelectTrigger id="new-post-event" className="w-full" {...errorProps('event')}>
                  <SelectValue placeholder="행사 고르기" />
                </SelectTrigger>
                <SelectContent>
                  {events.map((ev) => (
                    <SelectItem key={ev.id} value={ev.id}>
                      {ev.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errorText('event')}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="new-post-stage">단계</Label>
              <Select value={stage} onValueChange={(v) => setStage(v as EventStage)}>
                <SelectTrigger id="new-post-stage" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {EVENT_STAGES.filter((st) => st !== 'countdown').map((st) => (
                    <SelectItem key={st} value={st}>
                      {STAGE_LABELS[st]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {existing && (
              <p role="status" className="text-sm sm:col-span-2">
                이 단계 글이 이미 있습니다. <Link href={`/posts/${existing.id}`}>글 보기</Link>
              </p>
            )}
          </div>
        ))}

      {isMemoKind(kind) && (
        <div className="grid gap-1.5">
          <Label htmlFor="new-post-memo">사실 메모</Label>
          <Textarea
            id="new-post-memo"
            rows={6}
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            {...errorProps('memo')}
            aria-describedby={[invalid.memo && 'new-post-memo-error', 'new-post-memo-help']
              .filter(Boolean)
              .join(' ')}
          />
          <span id="new-post-memo-help" className="text-[13px] text-muted">
            글에 넣을 사실(날짜, 장소, 지원 방법 등)을 적습니다. 메모에 없는 내용은 쓰지 않습니다.{' '}
            <span className="font-mono tabular-nums">
              {memo.length.toLocaleString()} / {memoMaxChars.toLocaleString()}자
            </span>
          </span>
          {errorText('memo')}
        </div>
      )}

      {kind === 'news' && (
        <div className="grid gap-1.5">
          <Label htmlFor="new-post-topic">주제 (선택)</Label>
          <Input
            id="new-post-topic"
            value={topic}
            placeholder="예: 피클앱 내 미니앱 만들기"
            onChange={(e) => setTopic(e.target.value)}
            {...errorProps('topic')}
          />
          {errorText('topic')}
        </div>
      )}

      <div className="grid gap-1.5">
        <Label htmlFor="new-post-instruction">추가 지시 (선택)</Label>
        <Input
          id="new-post-instruction"
          value={instruction}
          placeholder="예: 짧고 밝게, 장소 변경을 먼저"
          onChange={(e) => setInstruction(e.target.value)}
          {...errorProps('instruction')}
        />
        {errorText('instruction')}
      </div>

      {kind !== 'event' && (
        <div className="grid gap-1.5">
          <Label htmlFor="new-post-desired">희망 게시 시각 (선택)</Label>
          <Input
            id="new-post-desired"
            type="datetime-local"
            className="w-fit"
            value={desiredAt}
            onChange={(e) => setDesiredAt(e.target.value)}
            aria-describedby="new-post-desired-help"
          />
          <span id="new-post-desired-help" className="text-[13px] text-muted">
            승인할 때 예약 일시에 채워 둡니다.
          </span>
        </div>
      )}

      <div className="grid justify-items-start gap-2">
        <Button type="submit" disabled={pending || !!existing}>
          AI로 쓰기
        </Button>
        <div role="status" className="text-[13px] text-muted">
          {pending && '글 생성을 요청하는 중입니다'}
        </div>
        {error && <ErrorText role="alert">{error}</ErrorText>}
      </div>
    </form>
  );
}
