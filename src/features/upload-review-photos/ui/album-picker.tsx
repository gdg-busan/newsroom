'use client';

import { useQuery } from '@tanstack/react-query';
import { ZoomInIcon } from 'lucide-react';
import { useId, useState } from 'react';
import { getIdTokenOrThrow } from '@/shared/lib/id-token';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';
import { PhotoViewer, PickedMark, pickedTileClass } from './photo-viewer';

type AlbumList = { photos: { id: string; thumbUrl: string; viewUrl: string }[]; hasMore: boolean };

const UNREADABLE =
  '앨범을 읽지 못했습니다. 앨범이 링크 공유로 열려 있는지 확인하고, 안 되면 「사진 올리기」를 써 주세요.';

const authorized = async () => ({
  headers: { authorization: `Bearer ${await getIdTokenOrThrow()}` },
});

/** 앨범 목록. 열 때마다 새로 읽는다(명세 §4-4). 실패 이유는 모두 같은 안내로 보인다. */
async function fetchAlbum(eventId: string): Promise<AlbumList> {
  const res = await fetch(`/api/events/${eventId}/album-photos`, await authorized());
  if (!res.ok) throw new Error(UNREADABLE);
  return res.json();
}

type Props = {
  eventId: string;
  hasAlbum: boolean;
  room: number;
  onImport: (files: File[]) => Promise<void>;
  /** 받기부터 저장까지 가져오는 동안 `true`. 그동안 「사진 올리기」를 막아 두 입구가 남은 장수를 함께 넘지 않게 한다. */
  onImportingChange: (importing: boolean) => void;
};

/** 행사 「구글 포토 앨범 링크」의 사진을 골라 「사진 올리기」와 같은 경로(`onImport`)로 넘긴다. */
export function AlbumPicker({ eventId, hasAlbum, room, onImport, onImportingChange }: Props) {
  const helpId = useId();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<string[]>([]);
  // 가져오는 중에 대화상자를 닫아도 받기·저장은 이어진다. 끝날 때까지 다시 열어 두 번째 가져오기를 시작하지 못하게 막는다.
  const [importing, setImporting] = useState(false);
  const blocked = !hasAlbum || room <= 0 || importing;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        aria-disabled={blocked || undefined}
        aria-describedby={hasAlbum ? undefined : helpId}
        onClick={() => {
          if (blocked) return;
          setNotes([]);
          setOpen(true);
        }}
      >
        앨범에서 고르기
      </Button>
      {!hasAlbum && (
        <p id={helpId} className="text-[13px] text-muted">
          「구글 포토 앨범 링크」를 저장하면 쓸 수 있습니다.
        </p>
      )}
      {/* 그리드의 단추 줄(flex-wrap)에서 줄을 바꿔 맨 아래에 보인다. 알림이 읽히도록 늘 두고 비면 숨긴다. */}
      <p role="status" className="order-last basis-full text-[13px] text-muted empty:hidden">
        {notes.join(' ')}
      </p>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          {open && (
            <AlbumBody
              eventId={eventId}
              room={room}
              onImport={onImport}
              onStart={() => {
                setNotes([]);
                setImporting(true);
                onImportingChange(true);
              }}
              onDone={(n) => {
                setImporting(false);
                onImportingChange(false);
                setNotes(n);
                setOpen(false);
              }}
              onCancel={() => setOpen(false)}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function AlbumBody({
  eventId,
  room,
  onImport,
  onStart,
  onDone,
  onCancel,
}: Omit<Props, 'hasAlbum' | 'onImportingChange'> & {
  onStart: () => void;
  onDone: (notes: string[]) => void;
  onCancel: () => void;
}) {
  const album = useQuery({
    queryKey: ['events', eventId, 'album-photos'],
    queryFn: () => fetchAlbum(eventId),
    gcTime: 0,
    retry: false,
  });
  const [picked, setPicked] = useState<string[]>([]);
  const [progress, setProgress] = useState('');
  const [viewing, setViewing] = useState<number | null>(null);
  const photos = album.data?.photos ?? [];
  const busy = progress !== '';
  const full = picked.length >= room;
  const toggle = (id: string) =>
    setPicked((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const shown = viewing === null ? undefined : photos[viewing];

  async function importPicked() {
    if (!picked.length || busy) return;
    const ids = photos.map((p) => p.id).filter((id) => picked.includes(id));
    const files: File[] = [];
    let skipped = 0;
    let failed = 0;
    onStart();
    // 한 장씩 받는다. 라우트 응답 마감을 사진 한 장 단위로 나눈다(명세 §5.2).
    for (const [i, id] of ids.entries()) {
      setProgress(`${i + 1}/${ids.length}장 가져오는 중`);
      try {
        const res = await fetch(`/api/events/${eventId}/album-photos/${id}`, await authorized());
        if (res.status === 415) skipped++;
        else if (!res.ok) failed++;
        else files.push(new File([await res.blob()], `${id}.jpg`, { type: 'image/jpeg' }));
      } catch {
        failed++;
      }
    }
    try {
      if (files.length) await onImport(files);
    } finally {
      onDone([
        ...(skipped ? [`${skipped}장은 사진이 아니어서 건너뛰었습니다.`] : []),
        ...(failed ? [`${failed}장은 받지 못했습니다. 다시 시도해 주세요.`] : []),
      ]);
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>앨범에서 고르기</DialogTitle>
        <DialogDescription>
          행사 앨범의 사진입니다. {room}장까지 고를 수 있습니다.
        </DialogDescription>
      </DialogHeader>

      {album.isError ? (
        <ErrorText>{UNREADABLE}</ErrorText>
      ) : !album.data ? (
        <div className="grid gap-2">
          <p className="text-[13px] text-muted">앨범을 불러오는 중입니다</p>
          <Skeleton className="h-40 w-full" />
        </div>
      ) : photos.length === 0 ? (
        <p className="text-[13px] text-muted">앨범에 사진이 없습니다.</p>
      ) : (
        <div className="grid gap-3">
          {album.data.hasMore && (
            <p className="text-[13px] text-muted">
              앨범의 처음 {photos.length}장만 보입니다. 나머지는 「사진 올리기」를 써 주세요.
            </p>
          )}
          <ul aria-label="앨범 사진" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photos.map((p, i) => {
              const order = picked.indexOf(p.id) + 1;
              const on = order > 0;
              return (
                <li key={p.id} className="relative">
                  <button
                    type="button"
                    aria-pressed={on}
                    disabled={busy || (!on && full)}
                    onClick={() => toggle(p.id)}
                    className={`relative block w-full cursor-pointer overflow-hidden rounded-[4px] p-0 disabled:cursor-not-allowed disabled:opacity-50 ${pickedTileClass(on)}`}
                  >
                    {/* biome-ignore lint/performance/noImgElement: 구글 포토의 공개 미리보기 주소를 그대로 보여 준다 */}
                    <img
                      src={p.thumbUrl}
                      alt=""
                      width={300}
                      height={375}
                      loading="lazy"
                      className="block h-auto w-full"
                    />
                    <span className="sr-only">사진 {i + 1}</span>
                  </button>
                  {on && <PickedMark order={order} />}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="absolute top-1.5 right-1.5 z-10"
                    onClick={() => setViewing(i)}
                  >
                    <ZoomInIcon aria-hidden="true" />
                    <span className="sr-only">사진 {i + 1} 크게 보기</span>
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {shown && viewing !== null && (
        <PhotoViewer
          open
          onOpenChange={(o) => !o && setViewing(null)}
          index={viewing}
          total={photos.length}
          name={`사진 ${viewing + 1}`}
          picked={picked.includes(shown.id)}
          canPick={!busy && !full}
          onToggle={() => !busy && toggle(shown.id)}
          onMove={setViewing}
        >
          {/* biome-ignore lint/performance/noImgElement: 구글 포토의 공개 사진 주소를 그대로 보여 준다 */}
          <img src={shown.viewUrl} alt="" width={1080} height={1350} />
        </PhotoViewer>
      )}

      <DialogFooter className="items-center">
        <p role="status" className="text-[13px] text-muted empty:hidden sm:mr-auto">
          {progress}
        </p>
        <Button type="button" variant="outline" onClick={onCancel}>
          취소
        </Button>
        <Button
          type="button"
          aria-disabled={!picked.length || busy || undefined}
          onClick={() => void importPicked()}
        >
          가져오기
        </Button>
      </DialogFooter>
    </>
  );
}
