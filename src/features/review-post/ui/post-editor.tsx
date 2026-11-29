'use client';

import { type ReactNode, useState } from 'react';
import {
  allowedLayouts,
  CAPTION_MAX,
  type CardLayout,
  type EventStage,
  hasPhotoSlides,
  type PostContent,
  type PostKind,
  slideLayout,
  THREADS_MAX,
} from '@/entities/post';
import { Button } from '@/shared/ui/button';
import { ErrorText } from '@/shared/ui/error-text';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { Panel } from '@/shared/ui/panel';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Textarea } from '@/shared/ui/textarea';
import { STATUS_STYLE } from '@/shared/ui/tokens';

/** 고를 수 있는 틀의 이름. 사진 틀은 코드가 정하므로 고르지 않는다. */
const LAYOUT_LABELS: Partial<Record<CardLayout, string>> = {
  cover: '표지',
  body: '본문',
  info: '행사 정보',
  dday: 'D-Day',
  cta: '신청 안내',
};

type Props = {
  /** 글 종류와 단계로 고를 수 있는 카드 틀이 정해진다. */
  kind: PostKind;
  stage?: EventStage | null;
  content: PostContent;
  /** 글이 마지막으로 저장된 시각. 바뀌면 다른 곳에서 고친 것이다. */
  updatedAt: string | null;
  readOnly?: boolean;
  onSave: (content: PostContent) => Promise<void>;
  /** 있으면 카드마다 왼쪽(216px)에 그리고 편집 칸을 오른쪽에 둔다(`sm` 미만은 위아래). */
  renderSlidePreview?: (index: number) => ReactNode;
  /** 「본문」 패널 제목 줄 오른쪽에 둘 버튼(복사 등). */
  bodyActions?: ReactNode;
};

const cardRow = 'grid gap-3 border-t border-line pt-3 first:border-t-0 first:pt-0';

function Count({ id, n, max }: { id: string; n: number; max: number }) {
  return (
    <span id={id} className={`font-mono text-xs ${n > max ? 'text-error' : 'text-muted'}`}>
      {n} / {max}
    </span>
  );
}

function LayoutSelect({
  n,
  current,
  allowed,
  disabled,
  onChange,
}: {
  n: number;
  current: CardLayout;
  allowed: CardLayout[];
  disabled?: boolean;
  onChange: (layout: CardLayout) => void;
}) {
  // 사진 글의 표지·마무리 카드는 사진 틀이라 바꾸지 않는다.
  if (!LAYOUT_LABELS[current]) return null;
  const options = allowed.includes(current) ? allowed : [...allowed, current];
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={`c${n - 1}-layout`}>카드 틀</Label>
      <Select value={current} disabled={disabled} onValueChange={(v) => onChange(v as CardLayout)}>
        <SelectTrigger
          id={`c${n - 1}-layout`}
          className="w-full"
          aria-label={`${n}번 카드 틀 ${LAYOUT_LABELS[current]}`}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((l) => (
            <SelectItem key={l} value={l}>
              {LAYOUT_LABELS[l]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** 「카드」(제목·본문·대체 텍스트)와 「본문」(캡션, 스레드 본문) 패널로 글을 고친다. */
export function PostEditor({
  kind,
  stage,
  content,
  updatedAt,
  readOnly,
  onSave,
  renderSlidePreview,
  bodyActions,
}: Props) {
  const [draft, setDraft] = useState(content);
  const [synced, setSynced] = useState({ updatedAt, content });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const { slides, caption } = draft.instagram;
  // 카드 라우트와 같은 규칙으로 틀을 정한다.
  const isPhotoPost = hasPhotoSlides(draft);
  const allowed = allowedLayouts(kind, stage);

  // 저장된 글이 바뀌면 고치던 내용이 없을 때만(내 저장이 돌아온 경우 포함) 다시 채운다.
  const incoming = updatedAt !== synced.updatedAt;
  const dirty = JSON.stringify(draft) !== JSON.stringify(synced.content);
  const sameAsDraft = JSON.stringify(content) === JSON.stringify(draft);
  if (incoming && (!dirty || sameAsDraft)) {
    setSynced({ updatedAt, content });
    setDraft(content);
  }
  const stale = incoming && dirty && !sameAsDraft;
  const loadLatest = () => {
    setSynced({ updatedAt, content });
    setDraft(content);
  };

  const setSlide = (i: number, patch: Partial<(typeof slides)[number]>) =>
    setDraft({
      ...draft,
      instagram: {
        ...draft.instagram,
        slides: slides.map((s, j) => (j === i ? { ...s, ...patch } : s)),
      },
    });

  async function save() {
    setNotice('');
    setError('');
    try {
      await onSave(draft);
      setNotice('수정을 저장했습니다');
    } catch (e) {
      setError(e instanceof Error ? e.message : '저장하지 못했습니다. 다시 시도해 주세요');
    }
  }

  return (
    <>
      <Panel
        title="카드"
        actions={<span className="text-[13px] text-muted tabular-nums">{slides.length}장</span>}
      >
        <div className="grid gap-6">
          {slides.map((s, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 카드 번호가 곧 식별자이고 장 수는 바뀌지 않는다
            <fieldset key={i} className={cardRow}>
              <legend className="pr-2 text-[15px] font-semibold">
                카드 {i + 1}
                {s.photo && (
                  <>
                    {' '}
                    <span className="text-[13px] font-normal text-muted">사진 카드</span>
                  </>
                )}
              </legend>
              <div
                className={
                  renderSlidePreview
                    ? 'grid gap-4 sm:grid-cols-[216px_minmax(0,1fr)] sm:items-start'
                    : undefined
                }
              >
                {renderSlidePreview?.(i)}
                <div className="grid gap-3">
                  {/* 사진 카드는 대체 텍스트만 고친다. 사진을 빼거나 바꾸려면 행사의 후기 사진에서 고른 뒤 다시 만든다. */}
                  {!s.photo && (
                    <>
                      <LayoutSelect
                        n={i + 1}
                        current={slideLayout(s, i, slides.length, isPhotoPost)}
                        allowed={allowed}
                        disabled={readOnly}
                        onChange={(layout) => setSlide(i, { layout })}
                      />
                      <div className="grid gap-1.5">
                        <Label htmlFor={`c${i}-title`}>카드 {i + 1} 제목</Label>
                        <Input
                          id={`c${i}-title`}
                          value={s.title}
                          readOnly={readOnly}
                          onChange={(e) => setSlide(i, { title: e.target.value })}
                        />
                      </div>
                      <div className="grid gap-1.5">
                        <Label htmlFor={`c${i}-body`}>카드 {i + 1} 본문</Label>
                        <Textarea
                          id={`c${i}-body`}
                          value={s.body}
                          readOnly={readOnly}
                          onChange={(e) => setSlide(i, { body: e.target.value })}
                        />
                      </div>
                    </>
                  )}
                  <div className="grid gap-1.5">
                    <Label htmlFor={`c${i}-alt`}>카드 {i + 1} 대체 텍스트</Label>
                    <Textarea
                      id={`c${i}-alt`}
                      value={s.alt}
                      readOnly={readOnly}
                      aria-describedby={`c${i}-alt-help`}
                      onChange={(e) => setSlide(i, { alt: e.target.value })}
                    />
                    <span id={`c${i}-alt-help`} className="text-[13px] text-muted">
                      인스타그램 게시 때 「대체 텍스트」에 붙여 넣습니다.
                    </span>
                  </div>
                </div>
              </div>
            </fieldset>
          ))}
        </div>
      </Panel>
      <Panel title="본문" actions={bodyActions}>
        <div className="grid gap-5">
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="post-caption">인스타그램 캡션</Label>
              <Count id="caption-count" n={caption.length} max={CAPTION_MAX} />
            </div>
            <Textarea
              id="post-caption"
              rows={4}
              value={caption}
              readOnly={readOnly}
              aria-describedby="caption-count"
              onChange={(e) =>
                setDraft({ ...draft, instagram: { ...draft.instagram, caption: e.target.value } })
              }
            />
          </div>
          <div className="grid gap-1.5">
            <div className="flex items-baseline justify-between">
              <Label htmlFor="post-threads">스레드 본문</Label>
              <Count id="threads-count" n={draft.threads.text.length} max={THREADS_MAX} />
            </div>
            <Textarea
              id="post-threads"
              rows={3}
              value={draft.threads.text}
              readOnly={readOnly}
              aria-describedby="threads-count"
              onChange={(e) => setDraft({ ...draft, threads: { text: e.target.value } })}
            />
          </div>
          <div className="flex flex-wrap items-center gap-3 border-t border-line pt-4">
            {!readOnly && (
              <Button type="button" onClick={save}>
                수정 저장
              </Button>
            )}
            <div
              role="status"
              className="text-[13px]"
              style={{ color: stale ? undefined : STATUS_STYLE.approved.fg }}
            >
              {stale ? '다른 사람이 이 글을 고쳤습니다' : notice}
            </div>
            {stale && (
              <Button type="button" variant="outline" size="sm" onClick={loadLatest}>
                최신 내용 불러오기
              </Button>
            )}
            <div role="alert">{error && <ErrorText>{error}</ErrorText>}</div>
          </div>
        </div>
      </Panel>
    </>
  );
}
