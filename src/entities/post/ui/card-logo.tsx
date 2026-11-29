import { CARD_COLORS } from '../model/card-tokens';

/** 로고 파일(data URL). 렌더러가 `public/brand/`에서 읽어 넘긴다. */
export type CardLogoSrc = { mark: string };

/**
 * GDG Busan 로고(2026-11-29 사용자 제공, `public/brand/`). 4색 괄호 표시 옆에 글자를 그린다.
 * 모든 테마에서 같은 모양이고 글자색만 바탕에 맞춘다(2026-11-29 사용자 결정).
 */
export function CardLogo({ src, onInk }: { src: CardLogoSrc; onInk: boolean }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        color: onInk ? CARD_COLORS.white : CARD_COLORS.ink,
      }}
    >
      {/* biome-ignore lint/performance/noImgElement: Satori 이미지다 */}
      <img src={src.mark} width={72} height={35} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 20, lineHeight: 1.3 }}>
        <span style={{ fontWeight: 700 }}>Google Developer Groups</span>
        <span style={{ opacity: 0.7 }}>Busan</span>
      </div>
    </div>
  );
}
