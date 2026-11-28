import type { EventColor } from '@/shared/ui/event-color';
import { EVENT_TONES } from '@/shared/ui/event-color';
import type { Slide } from '../model/schema';
import { CardLogo } from './card-logo';

export const CARD_SIZE = { width: 1080, height: 1350 } as const;

const BODY_MAX_HEIGHT = Math.round(38 * 1.6 * 9);
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * 인스타 카드 한 장. Satori가 그리므로 인라인 스타일과 flex만 쓴다.
 * 모양은 설계 명세 §11.2를 따른다.
 */
export function CardTemplate({
  slide,
  index,
  total,
  color,
  slug,
}: {
  slide: Slide;
  /** 0부터 센다. 화면에는 1부터 적는다. */
  index: number;
  total: number;
  color: EventColor;
  slug: string;
}) {
  const tone = EVENT_TONES[color];
  const mono = {
    fontFamily: "'Google Sans Code', Pretendard",
    color: tone.halftone,
    display: 'block',
    lineClamp: 1,
  } as const;
  // Satori는 keep-all에서 줄바꿈 문자를 공백으로 읽는다. 제목은 공백으로 합치고 본문은 문단마다 따로 그린다.
  const text = { display: 'block', wordBreak: 'keep-all' } as const;
  return (
    <div
      style={{
        ...CARD_SIZE,
        display: 'flex',
        padding: 48,
        background: '#1E1E1E',
        color: '#F0F0F0',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flexGrow: 1,
          // 긴 슬러그가 프레임을 밀어내지 않게 폭을 고정한다.
          width: CARD_SIZE.width - 96,
          padding: 72,
          border: `3px solid ${tone.core}`,
          borderRadius: 4,
        }}
      >
        <span style={{ ...mono, fontSize: 28, width: CARD_SIZE.width - 96 - 144 }}>{slug}</span>
        <div
          style={{
            ...text,
            lineClamp: 3,
            marginTop: 96,
            fontFamily: 'Source Han Serif KR',
            fontWeight: 700,
            fontSize: 72,
            lineHeight: 1.25,
            letterSpacing: '-0.02em',
          }}
        >
          {slide.title.replace(/\s*\n\s*/g, ' ')}
        </div>
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: 24,
            marginTop: 48,
            maxWidth: 820,
            // 본문 9줄을 넘는 부분은 자른다.
            maxHeight: BODY_MAX_HEIGHT,
            overflow: 'hidden',
            fontFamily: 'Pretendard',
            fontSize: 38,
            lineHeight: 1.6,
          }}
        >
          {slide.body
            .split(/\n+/)
            .filter(Boolean)
            .map((paragraph, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: 문단은 바뀌지 않는 정적 목록이다
              <div key={i} style={{ ...text, lineClamp: 9 }}>
                {paragraph}
              </div>
            ))}
        </div>
        <div style={{ display: 'flex', flexGrow: 1 }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <CardLogo />
          <span style={{ ...mono, fontSize: 32 }}>
            {pad(index + 1)} / {pad(total)}
          </span>
        </div>
      </div>
    </div>
  );
}
