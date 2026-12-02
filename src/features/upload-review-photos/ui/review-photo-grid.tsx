'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ZoomInIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { type Event, updateReviewPhotoCards } from '@/entities/event';
import {
  groupPhotoCards,
  MAX_PHOTO_CARDS,
  MAX_PHOTOS_PER_EVENT,
  MAX_SELECTED_PHOTOS,
  moveSelection,
  PHOTO_CARD_SIZES,
  type ReviewPhoto,
  readPhotoFull,
  type SelectionChange,
  selectedPhotos,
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Skeleton } from '@/shared/ui/skeleton';
import { compressPhoto } from '../model/compress';
import { AlbumPicker } from './album-picker';
import { PhotoViewer, PickedMark, pickedTileClass } from './photo-viewer';

const LIMIT_MESSAGE = `한 행사에 사진은 ${MAX_PHOTOS_PER_EVENT}장까지 올릴 수 있습니다.`;
const CARD_LIMIT_MESSAGE = `사진 카드는 ${MAX_PHOTO_CARDS}장까지입니다. 묶음을 늘리거나 사진을 빼 주세요.`;
const isCardSize = (n: number | undefined) =>
  (PHOTO_CARD_SIZES as readonly (number | undefined)[]).includes(n);

/** 미리보기 바이트를 이미지 주소로 바꾼다. 화면에서 빠지면 주소를 풀어 준다. */
function Thumb({
  bytes,
  className = 'block h-auto w-full',
}: {
  bytes: Uint8Array;
  className?: string;
}) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: 'image/jpeg' }));
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [bytes]);
  return (
    // biome-ignore lint/performance/noImgElement: 문서에 담긴 미리보기 바이트를 그대로 보여 준다
    <img src={src} alt="" width={270} height={338} className={className} />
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

/**
 * 후기 사진을 올리거나 행사 앨범에서 가져오고, 누른 순서대로 캐러셀에 넣을 사진을 고른다.
 * 고른 사진은 행사의 묶음(`cardSizes`, `review.photoCardSizes`)대로 사진 카드로 나눠 보이고 카드마다 장수를 고른다.
 */
export function ReviewPhotoGrid({
  eventId,
  hasAlbum,
  cardSizes,
}: {
  eventId: string;
  hasAlbum: boolean;
  cardSizes: number[];
}) {
  const key = ['events', eventId, 'photos'];
  // 행사 상세가 같은 키로 행사를 구독한다. 묶음을 바꾸면 이 캐시를 바로 고쳐 다음 클릭이 바뀐 값으로 계산한다.
  const eventKey = ['events', eventId];
  const photos = useFirestoreQuery<ReviewPhoto[]>(key, (onData, onError) =>
    subscribePhotos(eventId, onData, onError),
  );
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  // 묶음 변경 오류는 바꾼 카드 아래에 보인다. 좁은 화면에서 위쪽 알림이나 8장 목록의 끝은 몇 화면 떨어져 있다.
  // `attempt`는 같은 거부를 반복해도 알림을 새로 그려 다시 읽히게 하는 키다.
  const [cardError, setCardError] = useState<{
    index: number;
    message: string;
    attempt: number;
  } | null>(null);
  const showCardError = (index: number, message: string) =>
    setCardError((e) => ({ index, message, attempt: (e?.attempt ?? 0) + 1 }));
  const [status, setStatus] = useState('');
  // 순번이 아니라 id로 든다. 다른 운영진이 사진을 지워도 보던 사진이 바뀌지 않는다.
  const [viewingId, setViewingId] = useState<string | null>(null);

  const list = photos.data ?? [];
  const selected = selectedPhotos(list);
  const selectedCount = selected.length;
  const cards = groupPhotoCards(selected, cardSizes);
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
    // 고른 사진이 바뀌면 카드 수가 달라지므로 앞의 묶음 오류도 지운다.
    setErrors([]);
    setCardError(null);
    try {
      await updateSelection(eventId, changes);
    } catch {
      setErrors(['사진을 고르지 못했습니다. 다시 시도해 주세요.']);
    }
  }

  const latestSizes = () =>
    client.getQueryData<Event | null>(eventKey)?.review.photoCardSizes ?? cardSizes;
  const canPick = (id: string) => toggleSelection(latest(), id, latestSizes()).length > 0;

  function toggle(id: string) {
    setCardError(null);
    const current = latest();
    const changes = toggleSelection(current, id, latestSizes());
    if (!changes.length) {
      const full = current.filter((p) => p.selectedOrder !== null).length >= MAX_SELECTED_PHOTOS;
      setErrors([
        full ? `사진은 ${MAX_SELECTED_PHOTOS}장까지 고를 수 있습니다.` : CARD_LIMIT_MESSAGE,
      ]);
      return;
    }
    void save(changes);
  }

  /** 카드 `index`의 장수를 바꾼다. 앞 카드 값이 없으면 1장으로 채운다. 사진 카드가 8장을 넘으면 저장하지 않는다. */
  async function resize(index: number, size: number) {
    const prev = latestSizes();
    const next = Array.from({ length: Math.max(prev.length, index + 1) }, (_, i) =>
      i === index ? size : isCardSize(prev[i]) ? prev[i] : 1,
    );
    if (groupPhotoCards(selectedPhotos(latest()), next).length > MAX_PHOTO_CARDS) {
      showCardError(index, CARD_LIMIT_MESSAGE);
      return;
    }
    client.setQueryData<Event | null>(eventKey, (e) =>
      e ? { ...e, review: { ...e.review, photoCardSizes: next } } : e,
    );
    setCardError(null);
    setErrors([]);
    try {
      await updateReviewPhotoCards(eventId, next);
    } catch {
      showCardError(index, '사진 카드 묶음을 저장하지 못했습니다. 다시 시도해 주세요.');
    }
  }

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <h3 className="text-base">후기 사진</h3>
        <p className="text-[13px] text-muted">
          누른 순서대로 캐러셀에 들어갑니다. 사진은 {MAX_SELECTED_PHOTOS}장, 사진 카드는{' '}
          {MAX_PHOTO_CARDS}장까지입니다.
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

      {cards.length > 0 && (
        <div className="grid gap-3">
          <h4 className="text-[15px] font-semibold">사진 카드</h4>
          <ul aria-label="사진 카드" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {cards.map((card, i) => {
              const n = i + 1;
              const size = isCardSize(cardSizes[i]) ? cardSizes[i] : 1;
              return (
                <li key={card[0].id} className="grid content-start gap-2">
                  <p className="text-sm font-medium">카드 {n}</p>
                  {/* 실제 카드(`PhotoCard`)와 같게 놓는다: 1장 전체, 2장 위아래, 3장 위 하나·아래 둘, 4장 2×2. */}
                  <div className="grid aspect-[4/5] grid-cols-2 grid-rows-2 gap-1">
                    {card.map((p, j) => (
                      <div
                        key={p.id}
                        data-photo-cell
                        className={`overflow-hidden rounded-[4px] ${
                          card.length === 1
                            ? 'col-span-2 row-span-2'
                            : card.length === 2 || (card.length === 3 && j === 0)
                              ? 'col-span-2'
                              : ''
                        }`}
                      >
                        <Thumb bytes={p.thumb} className="block h-full w-full object-cover" />
                      </div>
                    ))}
                  </div>
                  <div>
                    <Select value={String(size)} onValueChange={(v) => void resize(i, Number(v))}>
                      <SelectTrigger className="w-full" aria-label={`카드 ${n} 사진 ${size}장`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {PHOTO_CARD_SIZES.map((s) => (
                          <SelectItem key={s} value={String(s)}>
                            {s}장
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div role="alert">
                      {cardError?.index === i && (
                        <ErrorText key={cardError.attempt} className="mt-2">
                          {cardError.message}
                        </ErrorText>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {viewed && (
        <PhotoViewer
          open
          onOpenChange={(o) => !o && setViewingId(null)}
          index={viewing}
          total={list.length}
          name={`사진 ${viewing + 1}`}
          picked={viewed.selectedOrder !== null}
          canPick={canPick(viewed.id)}
          onToggle={() => toggle(viewed.id)}
          onMove={(i) => setViewingId(list[i]?.id ?? null)}
        >
          <FullPhoto eventId={eventId} photo={viewed} />
        </PhotoViewer>
      )}
    </div>
  );
}
