import type { CardTheme } from '@/entities/event/@x/post';
import type { CardFacts } from '../../model/card-facts';
import { BRAND_CYCLE, CARD_COLORS } from '../../model/card-tokens';
import { CardLogo, type CardLogoSrc } from '../card-logo';
import { fitFontSize } from '../fit-font-size';
import {
  CARD_SIZE,
  type CardProps,
  oneLine,
  paragraphs,
  type Tone,
  textBlock,
  toneOf,
} from './parts';

type Shape = Record<string, string | number>;

/** 표지·D-Day 바탕 도형(견본: 표지 Build with AI / DevFest). I/O Extended는 왼쪽 4색 막대다. */
const SHAPES: Record<'buildWithAi' | 'devfest', Shape[]> = {
  buildWithAi: [
    {
      left: -160,
      top: -120,
      width: 520,
      height: 520,
      borderRadius: 520,
      background: CARD_COLORS.blue,
    },
    {
      right: -120,
      top: 260,
      width: 360,
      height: 360,
      borderRadius: 360,
      background: CARD_COLORS.red,
    },
    {
      left: -100,
      bottom: 180,
      width: 300,
      height: 300,
      borderRadius: 40,
      transform: 'rotate(18deg)',
      background: CARD_COLORS.yellow,
    },
    {
      right: -180,
      bottom: -200,
      width: 620,
      height: 620,
      borderRadius: 620,
      background: CARD_COLORS.green,
    },
  ],
  devfest: [
    {
      right: -60,
      top: 180,
      width: 420,
      height: 420,
      borderBottomLeftRadius: 420,
      background: CARD_COLORS.blue,
    },
    // 왼쪽 글자 칸과 겹치지 않게 노랑 원과 빨강 마름모를 견본보다 오른쪽에, 초록은 아래로 둔다.
    {
      right: 80,
      top: 660,
      width: 200,
      height: 200,
      borderRadius: 200,
      background: CARD_COLORS.yellow,
    },
    {
      left: -80,
      bottom: -180,
      width: 460,
      height: 300,
      borderRadius: 150,
      background: CARD_COLORS.green,
    },
    {
      right: 140,
      bottom: 200,
      width: 200,
      height: 200,
      transform: 'rotate(45deg)',
      background: CARD_COLORS.red,
    },
  ],
};

/** 도형은 바로 위 div의 자식으로 둔다. fragment로 감싸면 Satori가 `right` 위치를 틀리게 잡는다. */
function Backdrop({ theme }: { theme: CardTheme }) {
  if (theme === 'ioExtended')
    return (
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 40,
          height: 1350,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {BRAND_CYCLE.map((c) => (
          <div key={c} style={{ display: 'flex', flexGrow: 1, background: CARD_COLORS[c] }} />
        ))}
      </div>
    );
  return (
    <div style={{ position: 'absolute', left: 0, top: 0, ...CARD_SIZE, display: 'flex' }}>
      {SHAPES[theme].map((style, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: 고정된 도형 목록이다
        <div key={i} style={{ position: 'absolute', ...style }} />
      ))}
    </div>
  );
}

function Stage({
  tone,
  theme,
  logo,
  children,
}: {
  tone: Tone;
  theme: CardTheme;
  /** 주면 오른쪽 위에 로고를 그린다(표지만). */
  logo?: CardLogoSrc;
  children: React.ReactNode;
}) {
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
      <Backdrop theme={theme} />
      {logo && (
        <div style={{ position: 'absolute', right: 96, top: 56, display: 'flex' }}>
          <CardLogo src={logo} onInk={tone.onInk} />
        </div>
      )}
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          ...CARD_SIZE,
          display: 'flex',
          flexDirection: 'column',
          padding: theme === 'ioExtended' ? '120px 96px 120px 136px' : '120px 96px',
        }}
      >
        {children}
      </div>
    </div>
  );
}

const when = (f: CardFacts) => [f.dateLine, f.timeLine].filter(Boolean).join(' ');

function WhitePill({ children, size = 32 }: { children: string; size?: number }) {
  return (
    <span
      style={{
        background: CARD_COLORS.white,
        color: CARD_COLORS.ink,
        borderRadius: 999,
        padding: `${size / 2}px ${size}px`,
        fontSize: size,
        fontWeight: 700,
      }}
    >
      {children}
    </span>
  );
}

function Subtitle({ body, size = 38 }: { body: string; size?: number }) {
  const text = paragraphs(body).join(' ');
  if (!text) return null;
  return (
    <div style={{ ...textBlock, lineClamp: 3, fontSize: size, lineHeight: 1.5, opacity: 0.6 }}>
      {text}
    </div>
  );
}

// 큰 표지 글자는 4색으로 돌리되 바탕(paper) 위 노랑은 대비가 낮아 ink로 바꾼다.
const coverWordColor = (i: number) => {
  const c = BRAND_CYCLE[i % BRAND_CYCLE.length];
  return c === 'yellow' ? CARD_COLORS.ink : CARD_COLORS[c];
};

const COVER_STEPS = [
  [8, 150],
  [14, 120],
  [22, 96],
  [40, 76],
] as const;

/** 첫 카드. 테마마다 배치가 다르다(견본: 표지 Build with AI / I/O Extended / DevFest). */
export function CoverCard({ slide, theme, facts, logo }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  const words = title.split(' ').filter(Boolean);
  const size = fitFontSize(title, COVER_STEPS);
  const big = { fontSize: size, fontWeight: 700, lineHeight: 1.08, letterSpacing: '-0.03em' };

  if (theme === 'ioExtended') {
    const mark = Math.max(
      0,
      slide.highlight ? words.findIndex((w) => w.includes(slide.highlight as string)) : 0,
    );
    return (
      <Stage tone={tone} theme={theme} logo={logo}>
        <span style={{ fontSize: 34, fontWeight: 700 }}>
          {[facts.year, 'GDG Busan'].filter(Boolean).join(' · ')}
        </span>
        {facts.eventName && (
          <span style={{ marginTop: 8, fontSize: 30, opacity: 0.6 }}>{facts.eventName}</span>
        )}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            flexGrow: 1,
            gap: 32,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', ...big }}>
            {words.map((w, i) => (
              <span
                // biome-ignore lint/suspicious/noArrayIndexKey: 제목 어절은 바뀌지 않는 정적 목록이다
                key={i}
                style={{
                  marginRight: size * 0.26,
                  ...(i === mark
                    ? {
                        // 그라데이션은 I/O 표지의 핵심 단어 하나에만 쓴다(명세 §5.1).
                        backgroundImage: `linear-gradient(90deg, ${CARD_COLORS.blue}, ${CARD_COLORS.red}, ${CARD_COLORS.yellow})`,
                        backgroundClip: 'text',
                        color: 'transparent',
                      }
                    : {}),
                }}
              >
                {w}
              </span>
            ))}
          </div>
          <Subtitle body={slide.body} />
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 32 }}>
          <span style={{ fontWeight: 700 }}>{when(facts)}</span>
          <span style={{ fontWeight: 700 }}>{facts.venue ?? ''}</span>
        </div>
      </Stage>
    );
  }

  if (theme === 'devfest') {
    return (
      <Stage tone={tone} theme={theme} logo={logo}>
        <span
          style={{
            alignSelf: 'flex-start',
            background: CARD_COLORS.ink,
            color: CARD_COLORS.white,
            padding: '14px 28px',
            fontSize: 30,
            fontWeight: 700,
          }}
        >
          {['GDG Busan', facts.year].filter(Boolean).join(' · ')}
        </span>
        {/* 행사명은 띠에 넣지 않는다. 긴 행사명이 띠를 두 줄로 만들고 연도·GDG Busan이 겹친다(2026-11-29 사용자 결정). */}
        {facts.eventName && (
          <span style={{ marginTop: 20, fontSize: 30, opacity: 0.6, maxWidth: 600, lineClamp: 2 }}>
            {facts.eventName}
          </span>
        )}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            marginTop: 96,
            gap: 32,
            maxWidth: 600,
          }}
        >
          <div style={{ ...textBlock, ...big, lineHeight: 1.05, lineClamp: 4 }}>{title}</div>
          <Subtitle body={slide.body} size={38} />
        </div>
        <div style={{ display: 'flex', flexGrow: 1 }} />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 34 }}>
          {when(facts) && <span style={{ fontWeight: 700 }}>{when(facts)}</span>}
          {facts.venue && <span style={{ opacity: 0.6 }}>{facts.venue}</span>}
        </div>
      </Stage>
    );
  }

  return (
    <Stage tone={tone} theme={theme} logo={logo}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
        {facts.year && <span style={{ fontSize: 34, fontWeight: 700 }}>{facts.year}</span>}
        <span style={{ marginTop: 8, fontSize: 30, opacity: 0.6 }}>GDG Busan</span>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          flexGrow: 1,
          gap: 32,
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            maxWidth: 640,
            ...big,
          }}
        >
          {words.map((w, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: 제목 어절은 바뀌지 않는 정적 목록이다
              key={i}
              style={{ margin: `0 ${size * 0.13}px`, color: coverWordColor(i) }}
            >
              {w}
            </span>
          ))}
        </div>
        <div style={{ display: 'flex', textAlign: 'center', maxWidth: 760 }}>
          <Subtitle body={slide.body} size={36} />
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 16 }}>
        {when(facts) && <WhitePill>{when(facts)}</WhitePill>}
        {facts.venue && <WhitePill>{facts.venue}</WhitePill>}
      </div>
    </Stage>
  );
}

/** 카운트다운 첫 카드. D-값은 글의 `countdownDay`이고, 없으면 제목을 크게 쓴다(견본: D_DAY). */
export function DdayCard({ slide, theme, facts }: CardProps) {
  const tone = toneOf(theme);
  const title = oneLine(slide.title);
  // DevFest는 도형이 오른쪽에 있어 표지처럼 왼쪽에 맞춘다.
  const align = theme === 'devfest' ? 'flex-start' : 'center';
  return (
    <Stage tone={tone} theme={theme}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: align }}>
        {facts.year && <span style={{ fontSize: 34, fontWeight: 700 }}>{facts.year}</span>}
        {facts.eventName && (
          <span style={{ marginTop: 8, fontSize: 30, fontWeight: 700 }}>{facts.eventName}</span>
        )}
        <span style={{ marginTop: 4, fontSize: 28, opacity: 0.6 }}>GDG Busan</span>
      </div>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: align,
          flexGrow: 1,
          gap: 32,
        }}
      >
        {facts.dday !== undefined ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: align, gap: 32 }}>
            <span
              style={{ fontSize: 320, fontWeight: 700, lineHeight: 1, letterSpacing: '-0.05em' }}
            >
              {facts.dday === 0 ? 'D-Day' : `D-${facts.dday}`}
            </span>
            {title && <WhitePill size={38}>{title}</WhitePill>}
          </div>
        ) : (
          <div
            style={{
              ...textBlock,
              lineClamp: 3,
              textAlign: theme === 'devfest' ? 'left' : 'center',
              fontSize: fitFontSize(title, COVER_STEPS),
              fontWeight: 700,
              lineHeight: 1.1,
            }}
          >
            {title}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            textAlign: theme === 'devfest' ? 'left' : 'center',
            maxWidth: 760,
          }}
        >
          <Subtitle body={slide.body} size={34} />
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: align }}>
        {when(facts) && <WhitePill size={30}>{when(facts)}</WhitePill>}
      </div>
    </Stage>
  );
}
