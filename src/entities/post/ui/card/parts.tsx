import type { CardTheme } from '@/entities/event/@x/post';
import type { CardFacts } from '../../model/card-facts';
import { accentOf, CARD_COLORS } from '../../model/card-tokens';
import type { Slide } from '../../model/schema';
import { CardLogo, type CardLogoSrc } from '../card-logo';

export const CARD_SIZE = { width: 1080, height: 1350 } as const;

/** 틀 컴포넌트가 받는 값. Satori는 context를 쓰지 않으므로 값을 직접 넘긴다. */
export type CardProps = {
  slide: Slide;
  /** 0부터 센다. 화면에는 1부터 적는다. */
  index: number;
  total: number;
  theme: CardTheme;
  facts: CardFacts;
  /** 사진 틀의 사진(data URL). */
  photoSrc?: string;
  /** 사진 카드의 모든 사진(data URL, `photo`·`extraPhotos` 순서). */
  photoSrcs?: string[];
  logo: CardLogoSrc;
};

/** 테마의 바탕·글자색. I/O Extended만 어두운 바탕이다(명세 §5.2). */
export const toneOf = (theme: CardTheme) =>
  theme === 'ioExtended'
    ? { bg: CARD_COLORS.ink, fg: CARD_COLORS.white, onInk: true }
    : { bg: CARD_COLORS.paper, fg: CARD_COLORS.ink, onInk: false };
export type Tone = ReturnType<typeof toneOf>;

/** 4색 강조. 흰 바탕 작은 글자에는 노랑을 쓰지 않으므로 글자에는 `textAccent`를 쓴다. */
export const accent = (index: number) => CARD_COLORS[accentOf(index)];
export const textAccent = (index: number, tone: Tone) =>
  accentOf(index) === 'yellow' ? tone.fg : accent(index);

export const oneLine = (t: string) => t.replace(/\s*\n\s*/g, ' ').trim();
export const pad = (n: number) => String(n).padStart(2, '0');
export const paragraphs = (body: string) =>
  body
    .split(/\n\s*\n/)
    .map(oneLine)
    .filter(Boolean);

// Satori는 keep-all에서 줄바꿈 문자를 공백으로 읽는다. 제목은 공백으로 합치고 본문은 문단마다 따로 그린다.
export const textBlock = { display: 'block', wordBreak: 'keep-all' } as const;

export function PageNo({ index, total, tone }: { index: number; total: number; tone: Tone }) {
  return (
    <span style={{ fontSize: 26, fontWeight: 700, color: textAccent(index, tone) }}>
      {pad(index + 1)} / {pad(total)}
    </span>
  );
}

/** 노랑 알약 라벨. 바탕이 노랑이므로 글자는 늘 `ink`다. */
export function Pill({ children, size = 30 }: { children: string; size?: number }) {
  return (
    <span
      style={{
        alignSelf: 'flex-start',
        background: CARD_COLORS.yellow,
        color: CARD_COLORS.ink,
        borderRadius: 999,
        padding: `${size / 3}px ${size}px`,
        fontSize: size,
        fontWeight: 700,
      }}
    >
      {children}
    </span>
  );
}

/**
 * 어절마다 끊어 그리는 제목. 형광펜은 `highlight` 어절(없으면 첫 어절)에 칠한다(명세 §5.3).
 * Satori는 글자 안의 span을 줄바꿈하지 못해 어절을 flex로 감싸 줄을 바꾼다.
 */
export function MarkedTitle({
  title,
  highlight,
  size,
  color,
  marker,
  center = false,
}: {
  title: string;
  highlight?: string;
  size: number;
  color: string;
  marker: string;
  center?: boolean;
}) {
  const words = oneLine(title).split(' ').filter(Boolean);
  const mark = Math.max(0, highlight ? words.findIndex((w) => w.includes(highlight)) : 0);
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: center ? 'center' : 'flex-start',
        fontSize: size,
        fontWeight: 700,
        lineHeight: 1.22,
        letterSpacing: '-0.02em',
        color,
      }}
    >
      {words.map((w, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: 제목 어절은 바뀌지 않는 정적 목록이다
          key={i}
          style={{
            marginRight: i < words.length - 1 ? size * 0.26 : 0,
            ...(i === mark
              ? {
                  backgroundImage: `linear-gradient(transparent 58%, ${marker} 58%, ${marker} 88%, transparent 88%)`,
                }
              : {}),
          }}
        >
          {w}
        </span>
      ))}
    </div>
  );
}

/**
 * 패널 위쪽: 왼쪽 로고, 오른쪽 3줄 타이틀(연도 / 행사명 / GDG Busan).
 * 가운데에 두면 로고 폭 때문에 타이틀이 로고 옆에 끼어 오른쪽 정렬로 둔다(2026-11-29 사용자 지적).
 */
export function PanelHeader({
  facts,
  tone,
  logo,
}: {
  facts: CardFacts;
  tone: Tone;
  logo: CardLogoSrc;
}) {
  const lines = [facts.year, facts.eventName, 'GDG Busan'].filter(Boolean) as string[];
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        marginTop: 16,
        marginBottom: 24,
      }}
    >
      <CardLogo src={logo} onInk={tone.onInk} />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          fontSize: 22,
          lineHeight: 1.35,
          color: tone.fg,
          opacity: 0.6,
        }}
      >
        {lines.map((l) => (
          <span key={l} style={{ fontWeight: l === facts.eventName ? 700 : 400 }}>
            {l}
          </span>
        ))}
      </div>
    </div>
  );
}

/** 공통 본문 프레임: 바탕, 네 귀퉁이 4색 원(잘려 보임), 가운데 라운드 패널(명세 §5.2). */
export function PanelFrame({
  tone,
  padding = 56,
  gap = 40,
  children,
}: {
  tone: Tone;
  padding?: number;
  gap?: number;
  children: React.ReactNode;
}) {
  const circle = (pos: Record<string, number>, size: number, color: string) => (
    <div
      style={{
        position: 'absolute',
        ...pos,
        width: size,
        height: size,
        borderRadius: size,
        background: color,
      }}
    />
  );
  return (
    <div
      style={{
        ...CARD_SIZE,
        display: 'flex',
        position: 'relative',
        overflow: 'hidden',
        background: tone.bg,
        color: tone.fg,
        fontFamily: 'Pretendard',
      }}
    >
      {circle({ left: -140, top: -140 }, 360, CARD_COLORS.blue)}
      {circle({ right: -120, top: -100 }, 280, CARD_COLORS.red)}
      {circle({ left: -120, bottom: -120 }, 300, CARD_COLORS.yellow)}
      {circle({ right: -140, bottom: -140 }, 360, CARD_COLORS.green)}
      <div
        style={{
          position: 'absolute',
          left: 64,
          top: 64,
          width: 952,
          height: 1222,
          display: 'flex',
          borderRadius: 32,
          overflow: 'hidden',
          // 어두운 패널은 새 색을 만들지 않고 바탕(ink) 위에 흰색을 옅게 겹친다.
          background: tone.onInk ? tone.bg : CARD_COLORS.white,
        }}
      >
        {tone.onInk && (
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: 952,
              height: 1222,
              background: CARD_COLORS.white,
              opacity: 0.08,
            }}
          />
        )}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            width: 952,
            height: 1222,
            padding,
            gap,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** 사진. 패널 폭에 맞춰 가운데를 잘라 그린다. */
export function Photo({ src, width, height }: { src: string; width: number; height: number }) {
  return (
    // biome-ignore lint/performance/noImgElement: Satori 이미지다
    // biome-ignore lint/a11y/useAltText: 카드 이미지 안의 그림이다. 대체 텍스트는 게시물에 따로 단다
    <img src={src} width={width} height={height} style={{ objectFit: 'cover', borderRadius: 20 }} />
  );
}
