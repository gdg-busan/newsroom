'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ZoomInIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  MAX_PHOTOS_PER_EVENT,
  MAX_SELECTED_PHOTOS,
  moveSelection,
  type ReviewPhoto,
  readPhotoFull,
  type SelectionChange,
  subscribePhotos,
  toggleSelection,
  updateSelection,
  uploadPhoto,
} from '@/entities/review-photo';
import { getClientAuth } from '@/shared/lib/firebase';
import { useFirestoreQuery } from '@/shared/lib/query';
import { Button } from '@/shared/ui/button';
import { ErrorState } from '@/shared/ui/error-state';
import { ErrorText } from '@/shared/ui/error-text';
import { Skeleton } from '@/shared/ui/skeleton';
import { compressPhoto } from '../model/compress';
import { AlbumPicker } from './album-picker';
import { PhotoViewer, PickedMark, pickedTileClass } from './photo-viewer';

const LIMIT_MESSAGE = `한 행사에 사진은 ${MAX_PHOTOS_PER_EVENT}장까지 올릴 수 있습니다.`;

/** 미리보기 바이트를 이미지 주소로 바꾼다. 화면에서 빠지면 주소를 풀어 준다. */
function Thumb({ bytes }: { bytes: Uint8Array }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' }));
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [bytes]);
  return (
    // biome-ignore lint/performance/noImgElement: 문서에 담긴 미리보기 바이트를 그대로 보여 준다
    <img src={src} alt="" width={270} height={338} className="block h-auto w-full" />
  );
}

/** 크게 보기의 사진. 원본을 읽는 동안이나 원본이 없으면 미리보기를 보인다. */
function FullPhoto({ eventId, photo }: { eventId: string; photo: ReviewPhoto }) {
  const full = useQuery({
    queryKey: ['review-photo-full', eventId, photo.id],
    queryFn: () => readPhotoFull({ eventId, photoId: photo.id }),
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
  });
  return <Thumb bytes={full.data ?? photo.thumb} />;
}

/** 후기 사진을 올리거나 행사 앨범에서 가져오고, 누른 순서대로 캐러셀에 넣을 사진을 고른다. */
export function ReviewPhotoGrid({ eventId, hasAlbum }: { eventId: string; hasAlbum: boolean }) {
  const key = ['events', eventId, 'photos'];
  const photos = useFirestoreQuery<ReviewPhoto[]>(key, (onData, onError) =>
    subscribePhotos(eventId, onData, onError),
  );
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [status, setStatus] = useState('');
  // 순번이 아니라 id로 든다. 다른 운영진이 사진을 지워도 보던 사진이 바뀌지 않는다.
  const [viewingId, setViewingId] = useState<string | null>(null);

  const list = photos.data ?? [];
  const selectedCount = list.filter((p) => p.selectedOrder !== null).length;
  const full = list.length >= MAX_PHOTOS_PER_EVENT;
  const viewing = list.findIndex((p) => p.id === viewingId);
  const viewed = list[viewing];

  async function upload(files: File[]) {
    setBusy(true);
    setErrors([]);
    setStatus('');
    const room = MAX_PHOTOS_PER_EVENT - list.length;
    const found: string[] = files.length > room ? [LIMIT_MESSAGE] : [];
    const by = getClientAuth().currentUser?.email ?? '';
    let done = 0;
    // 한 장씩 줄여 올린다. 큰 사진 여러 장을 한꺼번에 디코딩하면 휴대폰 메모리가 모자란다.
    for (const file of files.slice(0, Math.max(0, room))) {
      let blobs: Awaited<ReturnType<typeof compressPhoto>>;
      try {
        blobs = await compressPhoto(file);
      } catch {
        found.push(`사진을 줄이지 못했습니다: ${file.name}`);
        continue;
      }
      try {
        await uploadPhoto(eventId, { ...blobs, by });
        done++;
      } catch {
        found.push(`사진을 올리지 못했습니다: ${file.name}`);
      }
    }
    setErrors(found);
    if (done) setStatus(`사진 ${done}장을 올렸습니다.`);
    setBusy(false);
  }

  // 저장 응답을 기다리지 않고 바로 화면에 반영한다. 빠르게 두 번 누를 때 두 번째가 예전 번호로 계산하지 않게 한다.
  // 저장에 실패하면 Firestore 구독이 원래 값을 다시 보낸다.
  const latest = () => client.getQueryData<ReviewPhoto[]>(key) ?? [];
  async function save(changes: SelectionChange[]) {
    if (!changes.length) return;
    client.setQueryData<ReviewPhoto[]>(
      key,
      latest().map((p) => {
        const c = changes.find((x) => x.id === p.id);
        return c ? { ...p, selectedOrder: c.selectedOrder } : p;
      }),
    );
    setErrors([]);
    try {
      await updateSelection(eventId, changes);
    } catch {
      setErrors(['사진을 고르지 못했습니다. 다시 시도해 주세요.']);
    }
  }

  function toggle(id: string) {
    const changes = toggleSelection(latest(), id);
    if (!changes.length) {
      setErrors([`사진은 ${MAX_SELECTED_PHOTOS}장까지 고를 수 있습니다.`]);
      return;
    }
    void save(changes);
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h3 className="text-base">후기 사진</h3>
        <p className="text-[13px] text-muted">
          누른 순서대로 캐러셀에 들어갑니다. {MAX_SELECTED_PHOTOS}장까지 고를 수 있습니다.
        </p>
      </div>

      {/* 빈 알림 영역이 격자 칸 간격을 만들지 않도록 단추·알림을 한 칸에 둔다. */}
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={busy || importing || full || !photos.data}
            onClick={() => input.current?.click()}
          >
            {busy ? '올리는 중' : '사진 올리기'}
          </Button>
          <AlbumPicker
            eventId={eventId}
            hasAlbum={hasAlbum}
            // 「사진 올리기」로 올리는 중에는 막는다. 가져오기가 부른 `upload`의 `busy`는 열린 대화상자에 그대로 둔다.
            room={photos.data && (importing || !busy) ? MAX_PHOTOS_PER_EVENT - list.length : 0}
            onImport={upload}
            onImportingChange={setImporting}
          />
          <input
            ref={input}
            type="file"
            accept="image/*"
            multiple
            hidden
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = '';
              if (files.length) void upload(files);
            }}
          />
          {photos.data && (
            <p className="text-[13px] text-muted">
              고른 사진 {selectedCount}장 / 올린 사진 {list.length}장
            </p>
          )}
        </div>
        {full && <p className="mt-2 text-[13px] text-muted">{LIMIT_MESSAGE}</p>}
        <div role="alert">
          {errors.map((e) => (
            <ErrorText key={e} className="mt-2">
              {e}
            </ErrorText>
          ))}
        </div>
        <p role="status" className="mt-2 text-[13px] text-muted empty:hidden">
          {status}
        </p>
      </div>

      {photos.isError ? (
        <ErrorState title="사진을 불러오지 못했습니다" />
      ) : !photos.data ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        list.length > 0 && (
          <ul
            aria-label="후기 사진"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6"
          >
            {list.map((p, i) => {
              const name = `사진 ${i + 1}`;
              const order = p.selectedOrder;
              return (
                <li key={p.id} className="relative grid content-start gap-2">
                  <button
                    type="button"
                    aria-pressed={order !== null}
                    onClick={() => toggle(p.id)}
                    className={`relative cursor-pointer overflow-hidden rounded-[4px] p-0 ${pickedTileClass(order !== null)}`}
                  >
                    <Thumb bytes={p.thumb} />
                    <span className="sr-only">
                      {order !== null ? `${name}, ${order}번째로 고름` : name}
                    </span>
                  </button>
                  {order !== null && <PickedMark order={order} />}
                  <Button
                    type="button"
                    variant="outline"
                    size="icon-sm"
                    className="absolute top-1.5 right-1.5 z-10"
                    onClick={() => setViewingId(p.id)}
                  >
                    <ZoomInIcon aria-hidden="true" />
                    <span className="sr-only">{name} 크게 보기</span>
                  </Button>
                  {order !== null && (
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={order === 1}
                        onClick={() => void save(moveSelection(latest(), p.id, -1))}
                      >
                        앞으로 <span className="sr-only">({name})</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        disabled={order === selectedCount}
                        onClick={() => void save(moveSelection(latest(), p.id, 1))}
                      >
                        뒤로 <span className="sr-only">({name})</span>
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}

      {viewed && (
        <PhotoViewer
          open
          onOpenChange={(o) => !o && setViewingId(null)}
          index={viewing}
          total={list.length}
          name={`사진 ${viewing + 1}`}
          picked={viewed.selectedOrder !== null}
          canPick={selectedCount < MAX_SELECTED_PHOTOS}
          onToggle={() => toggle(viewed.id)}
          onMove={(i) => setViewingId(list[i]?.id ?? null)}
        >
          <FullPhoto eventId={eventId} photo={viewed} />
        </PhotoViewer>
      )}
    </div>
  );
}
