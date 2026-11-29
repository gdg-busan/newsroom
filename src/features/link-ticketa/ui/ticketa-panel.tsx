'use client';

import { useRef, useState } from 'react';
import {
  type Event,
  PUBLIC_FIELD_LABELS,
  type PublicFieldKey,
  parseCapacity,
} from '@/entities/event';
import { seoulDate, seoulTime } from '@/shared/lib/date';
import type { EventPageProposals } from '@/shared/lib/ticketa';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { ConfirmAction } from '@/shared/ui/confirm-action';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Skeleton } from '@/shared/ui/skeleton';
import { usePrefill, useTicketaEvents } from '../api/use-ticketa';

type Props = {
  event: Event;
  /** 체크한 제안만 넘긴다. 저장은 하지 않고 `confirmed`도 바꾸지 않는다. */
  onApplyProposals: (proposals: EventPageProposals) => void;
  /** 연결할 티켓타코 행사 id. 해제하면 `null`. 저장하지 못하면 던진다. */
  onLink: (ticketaEventId: string | null) => Promise<void> | void;
};

const keysOf = (p: EventPageProposals) => Object.keys(p) as (keyof EventPageProposals)[];

export function TicketaPanel({ event, onApplyProposals, onLink }: Props) {
  const [url, setUrl] = useState('');
  const [proposals, setProposals] = useState<EventPageProposals | null>(null);
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [status, setStatus] = useState('');
  const [picked, setPicked] = useState('');
  const statusRef = useRef<HTMLParagraphElement>(null);
  const prefill = usePrefill();
  const events = useTicketaEvents();
  const { eventId, registeredCount, syncedAt } = event.ticketa;
  const linked = events.data?.events.find((e) => e.id === eventId);
  const capacity = parseCapacity(event.public.capacity.value);

  const fetchProposals = async () => {
    setStatus('');
    setProposals(null);
    try {
      const next = await prefill.mutateAsync(url.trim());
      setProposals(next);
      setChecked(new Set(keysOf(next)));
      setStatus(`제안 ${keysOf(next).length}건을 가져왔습니다`);
    } catch {
      // 오류는 아래 alert에서 알린다.
    }
  };

  const apply = () => {
    if (!proposals) return;
    onApplyProposals(Object.fromEntries(Object.entries(proposals).filter(([k]) => checked.has(k))));
    setProposals(null);
    setStatus('선택한 정보를 폼에 채웠습니다. 아래 「저장」을 눌러야 저장됩니다');
  };

  const link = async (next: string | null) => {
    setStatus('');
    try {
      await onLink(next);
      setPicked('');
      setStatus(next ? '연결했습니다' : '연결을 해제했습니다');
      // 눌렀던 단추가 사라지므로 포커스를 상태 문구로 옮겨 위치를 잃지 않게 한다.
      setTimeout(() => statusRef.current?.focus(), 0);
    } catch {
      // 저장 오류는 화면 위쪽에서 알린다.
    }
  };

  return (
    <section aria-labelledby="sec-ticketa" className="grid gap-4">
      {/* 행사 상세 「일정·글」 탭에서 h1 다음 단계다. 글자 크기는 그대로 둔다. */}
      <h2 id="sec-ticketa" className="text-base">
        티켓타코
      </h2>

      <div className="grid gap-2">
        <Label htmlFor="ticketa-url">티켓타코 행사 링크</Label>
        <div className="flex gap-2">
          <Input
            id="ticketa-url"
            type="url"
            inputMode="url"
            placeholder="https://ticketa.co/event/…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <Button
            type="button"
            disabled={!url.trim() || prefill.isPending}
            onClick={fetchProposals}
          >
            정보 가져오기
          </Button>
        </div>
        {prefill.isError && (
          <ErrorText role="alert">
            정보를 가져오지 못했습니다. 링크를 확인한 뒤 다시 시도해 주세요.
          </ErrorText>
        )}
      </div>
      <p ref={statusRef} tabIndex={-1} role="status" className="text-sm text-muted">
        {status}
      </p>

      {proposals && (
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[13px] font-semibold">가져온 정보</legend>
          {keysOf(proposals).map((key) => {
            const id = `ticketa-proposal-${key}`;
            const current = event.public[key as PublicFieldKey].value;
            return (
              <div key={key} className="flex items-start gap-2">
                <Checkbox
                  id={id}
                  checked={checked.has(key)}
                  onCheckedChange={(on) =>
                    setChecked((prev) => {
                      const next = new Set(prev);
                      if (on) next.add(key);
                      else next.delete(key);
                      return next;
                    })
                  }
                />
                <Label htmlFor={id} className="grid gap-0.5 font-normal">
                  <span className="font-semibold">{PUBLIC_FIELD_LABELS[key]}</span>
                  <span>{proposals[key]}</span>
                  <span className="text-xs text-muted">
                    {current ? `지금 값: ${current}` : '지금 값: 비어 있음'}
                  </span>
                </Label>
              </div>
            );
          })}
          <Button
            type="button"
            className="justify-self-start"
            disabled={checked.size === 0}
            onClick={apply}
          >
            선택한 정보 반영
          </Button>
        </fieldset>
      )}

      {eventId ? (
        <div className="grid gap-2 text-sm">
          <p className="grid gap-0.5">
            <span>
              <span className="font-semibold">연결됨:</span> {linked?.title ?? '티켓타코 행사'}
              {' · '}
              {registeredCount === null
                ? '신청 인원 아직 동기화하지 않음'
                : `신청 ${registeredCount}명 / ${capacity === null ? '정원 미입력' : `정원 ${capacity}명`}`}
            </span>
            {syncedAt && (
              <span className="text-xs text-muted">
                마지막 동기화{' '}
                <time
                  dateTime={syncedAt}
                >{`${seoulDate(syncedAt).replaceAll('-', '.')} ${seoulTime(syncedAt)}`}</time>
              </span>
            )}
          </p>
          <ConfirmAction
            label="연결 해제"
            confirmLabel="정말 해제"
            className="w-fit"
            onConfirm={() => link(null)}
          />
        </div>
      ) : events.isError ? (
        <ErrorText role="alert">티켓타코 행사 목록을 불러오지 못했습니다.</ErrorText>
      ) : events.data?.disabled ? (
        <p className="text-sm text-muted">티켓타코 API 키를 설정하면 신청 인원을 볼 수 있습니다</p>
      ) : (
        <div className="grid gap-2">
          <Label htmlFor="ticketa-event">연결할 티켓타코 행사</Label>
          {events.data?.events.length ? (
            <div className="flex items-center gap-2">
              <Select value={picked} onValueChange={setPicked}>
                <SelectTrigger
                  id="ticketa-event"
                  aria-label="티켓타코 행사 선택"
                  className="min-w-0 flex-1"
                >
                  <SelectValue placeholder="행사를 고르세요" />
                </SelectTrigger>
                <SelectContent>
                  {events.data.events.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.title}
                      {e.startAt && ` (${seoulDate(e.startAt).replaceAll('-', '.')})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" disabled={!picked} onClick={() => link(picked)}>
                연결
              </Button>
            </div>
          ) : events.isPending ? (
            <Skeleton lines={1} label="티켓타코 행사를 불러오는 중입니다" />
          ) : (
            <p className="text-sm text-muted">연결할 수 있는 행사가 없습니다.</p>
          )}
        </div>
      )}
    </section>
  );
}
