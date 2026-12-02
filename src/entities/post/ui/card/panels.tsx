import { planBodyLayout } from '../../model/card-layout';
import { BRAND_CYCLE, CARD_COLORS } from '../../model/card-tokens';
import { MAX_PHOTOS_PER_CARD } from '../../model/schema';
import { CardLogo } from '../card-logo';
import { fitFontSize } from '../fit-font-size';
import {
  accent,
  type CardProps,
  MarkedTitle,
  oneLine,
  PageNo,
  PanelFrame,
  PanelHeader,
  Photo,
  Pill,
  paragraphs,
  textBlock,
  toneOf,
} from './parts';

/** 머리·쪽 번호 사이 칸. 글이 넘쳐도 쪽 번호를 밀어내지 않게 잘라 낸다. */
const middle = {
  display: 'flex',
  flexDirection: 'column',
  flexGrow: 1,
  flexShrink: 1,
  minHeight: 0,
  overflow: 'hidden',
} as const;

/** 패널 안쪽 폭(952 - 양쪽 padding). */
const inner = (padding: number) => 952 - padding * 2;

function Footer({ left, ...page }: { left?: string } & Parameters<typeof PageNo>[0]) {
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-end',
        marginTop: 'auto',
        flexShrink: 0,
        gap: 32,
      }}
    >
      <span style={{ ...textBlock, lineClamp: 2, fontSize: 28, opacity: 0.6, maxWidth: 680 }}>
        {left ?? ''}
      </span>
      <PageNo {...page} />
    </div>
  );
}

function FactRow({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <Pill size={28}>{label}</Pill>
      <span style={{ ...textBlock, lineClamp: 2, fontSize: 32, lineHeight: 1.45 }}>{value}</span>
    </div>
  );
}

/** 가운데 카드: 형광펜 제목과 본문(견본: 공통 프레임). */
export function BodyCard({ slide, index, total, theme, facts, logo }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  return (
    <PanelFrame tone={tone}>
      <PanelHeader facts={facts} tone={tone} logo={logo} />
      <div style={{ ...middle, gap: 40, marginTop: 40 }}>
        <MarkedTitle
          title={title}
          highlight={slide.highlight}
          size={fitFontSize(title, [
            [12, 84],
            [24, 72],
            [40, 60],
          ])}
          color={tone.fg}
          marker={accent(index)}
        />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24, fontSize: 38 }}>
          {planBodyLayout(paragraphs(slide.body)).map(({ text, maxLines }, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: 문단은 바뀌지 않는 정적 목록이다
            <div key={i} style={{ ...textBlock, lineClamp: maxLines, lineHeight: 1.6 }}>
              {text}
            </div>
          ))}
        </div>
      </div>
      <Footer index={index} total={total} tone={tone} />
    </PanelFrame>
  );
}

/** 행사 소개: 훅 상자와 확정된 사실 줄(견본: INTRO). */
export function InfoCard({ slide, index, total, theme, facts, logo }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  const when = [facts.dateLine, facts.timeLine].filter(Boolean).join(' ');
  return (
    <PanelFrame tone={tone}>
      <PanelHeader facts={facts} tone={tone} logo={logo} />
      <div style={{ ...middle, gap: 32 }}>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            border: `3px solid ${tone.fg}`,
            borderRadius: 24,
            padding: '36px 40px',
          }}
        >
          <div
            style={{
              ...textBlock,
              lineClamp: 2,
              fontSize: fitFontSize(title, [
                [18, 48],
                [40, 40],
              ]),
              fontWeight: 700,
              lineHeight: 1.3,
            }}
          >
            {title}
          </div>
          <div style={{ ...textBlock, lineClamp: 3, fontSize: 30, lineHeight: 1.6, opacity: 0.6 }}>
            {paragraphs(slide.body).join(' ')}
          </div>
        </div>
        <FactRow label="날짜와 시간" value={when} />
        <FactRow label="장소" value={facts.venue} />
        <FactRow label="이런 분께 추천해요" value={facts.audience} />
        <FactRow label="정원" value={facts.capacity} />
      </div>
      <Footer index={index} total={total} tone={tone} />
    </PanelFrame>
  );
}

/** 마지막 카드: 제목과 신청 방법·마감·정원(견본: CTA). */
export function CtaCard({ slide, index, total, theme, facts, logo }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  const body = paragraphs(slide.body).join(' ');
  return (
    <PanelFrame tone={tone} gap={48}>
      <PanelHeader facts={facts} tone={tone} logo={logo} />
      <div style={{ ...middle, justifyContent: 'center', gap: 36 }}>
        <MarkedTitle
          title={title}
          highlight={slide.highlight}
          size={fitFontSize(title, [
            [8, 92],
            [16, 76],
            [40, 60],
          ])}
          color={tone.fg}
          marker={accent(index)}
        />
        {body && (
          <div style={{ ...textBlock, lineClamp: 3, fontSize: 34, lineHeight: 1.6, opacity: 0.6 }}>
            {body}
          </div>
        )}
        <FactRow
          label="신청 방법"
          value={facts.signup?.hasLink ? '프로필 링크에서 신청' : undefined}
        />
        <FactRow label="마감" value={facts.signup?.closes} />
        <FactRow label="정원" value={facts.capacity} />
      </div>
      <Footer index={index} total={total} tone={tone} />
    </PanelFrame>
  );
}

/** 사진 글 첫 카드: 표지 사진, 「후기」 라벨, 형광펜 제목(견본: 후기 표지). */
export function PhotoCoverCard({ slide, index, total, theme, facts, photoSrc, logo }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  const body = paragraphs(slide.body).join(' ');
  return (
    <PanelFrame tone={tone} padding={40} gap={36}>
      {photoSrc && <Photo src={photoSrc} width={inner(40)} height={640} />}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          gap: 20,
          padding: '0 16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <Pill size={28}>후기</Pill>
          <CardLogo src={logo} onInk={tone.onInk} />
        </div>
        <MarkedTitle
          title={title}
          highlight={slide.highlight}
          size={fitFontSize(title, [
            [10, 76],
            [20, 64],
            [40, 52],
          ])}
          color={tone.fg}
          marker={accent(index)}
        />
        {body && (
          <div style={{ ...textBlock, lineClamp: 2, fontSize: 32, lineHeight: 1.5, opacity: 0.6 }}>
            {body}
          </div>
        )}
        <Footer
          left={[facts.dateLine, facts.eventName].filter(Boolean).join(' · ')}
          index={index}
          total={total}
          tone={tone}
        />
      </div>
    </PanelFrame>
  );
}

/** 사진 칸 사이 간격. */
const PHOTO_GAP = 16;

/**
 * 사진 카드의 사진 칸(명세 §5.4). 1장은 한 칸, 2장은 위아래, 3장은 위 하나·아래 둘, 4장은 2×2다.
 * 5장째부터는 그리지 않는다(생성이 4장까지 묶는다).
 */
function PhotoGrid({
  srcs: all,
  width,
  height,
}: {
  srcs: string[];
  width: number;
  height: number;
}) {
  const srcs = all.slice(0, MAX_PHOTOS_PER_CARD);
  const rows =
    srcs.length === 4
      ? [srcs.slice(0, 2), srcs.slice(2, 4)]
      : [srcs.slice(0, 1), srcs.slice(1)].filter((r) => r.length > 0);
  const rowHeight = (height - PHOTO_GAP * (rows.length - 1)) / rows.length;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: PHOTO_GAP }}>
      {rows.map((row, r) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 칸 배치는 바뀌지 않는 정적 목록이다
        <div key={r} style={{ display: 'flex', gap: PHOTO_GAP }}>
          {row.map((src, i) => (
            <Photo
              // biome-ignore lint/suspicious/noArrayIndexKey: 칸 배치는 바뀌지 않는 정적 목록이다
              key={i}
              src={src}
              width={(width - PHOTO_GAP * (row.length - 1)) / row.length}
              height={rowHeight}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

/** 사진 카드: 사진 1~4장과 설명 한 줄(견본: 후기 사진). 설명은 `body`(없으면 `title`)다. */
export function PhotoCard({ slide, index, total, theme, photoSrcs = [] }: CardProps) {
  const tone = toneOf(theme);
  const caption = oneLine(slide.body || slide.title);
  return (
    <PanelFrame tone={tone} padding={40} gap={32}>
      {photoSrcs.length > 0 && (
        <PhotoGrid srcs={photoSrcs} width={inner(40)} height={caption ? 960 : 1060} />
      )}
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 32,
          padding: '0 16px 8px',
          marginTop: 'auto',
        }}
      >
        <div
          style={{
            ...textBlock,
            lineClamp: 2,
            fontSize: 38,
            fontWeight: 700,
            lineHeight: 1.4,
            maxWidth: 700,
          }}
        >
          {caption}
        </div>
        <PageNo index={index} total={total} tone={tone} />
      </div>
    </PanelFrame>
  );
}

/** 사진 글 마지막 카드: 단체 사진, 제목, 숫자(견본: 후기 마무리). 숫자는 `facts.stats`에서만 읽는다. */
export function PhotoClosingCard({ slide, index, total, theme, facts, photoSrc }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  const stats = facts.stats?.slice(0, 4) ?? [];
  return (
    <PanelFrame tone={tone} padding={40} gap={36}>
      {photoSrc && <Photo src={photoSrc} width={inner(40)} height={520} />}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          gap: 36,
          padding: '0 16px',
        }}
      >
        <MarkedTitle
          title={title}
          highlight={slide.highlight}
          size={fitFontSize(title, [
            [12, 64],
            [24, 56],
            [40, 48],
          ])}
          color={tone.fg}
          marker={accent(index)}
        />
        {stats.length > 0 && (
          <div style={{ display: 'flex', gap: 20 }}>
            {stats.map((s, i) => (
              <div
                key={s.label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  flexGrow: 1,
                  flexBasis: 0,
                  gap: 8,
                  borderTop: `8px solid ${CARD_COLORS[BRAND_CYCLE[i]]}`,
                  paddingTop: 16,
                }}
              >
                <span style={{ fontSize: 64, fontWeight: 700, lineHeight: 1 }}>{s.value}</span>
                <span style={{ fontSize: 26, opacity: 0.6 }}>{s.label}</span>
              </div>
            ))}
          </div>
        )}
        <Footer left={paragraphs(slide.body).join(' ')} index={index} total={total} tone={tone} />
      </div>
    </PanelFrame>
  );
}
