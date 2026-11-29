import { CARD_COLORS } from '../model/card-tokens';

/** 로고 파일(data URL). 렌더러가 `public/brand/`에서 읽어 넘긴다. */
export type CardLogoSrc = { lockup: string; lockupRatio: number; mark: string };

/**
 * 패널 왼쪽 위 GDG Busan 로고(2026-11-29 사용자 제공, `public/brand/`).
 * 어두운 바탕에서는 락업의 회색 글자가 잘 보이지 않아 표시(mark)와 흰 글자로 그린다.
 */
export function CardLogo({ src, onInk }: { src: CardLogoSrc; onInk: boolean }) {
  if (!onInk)
    return (
      // biome-ignore lint/performance/noImgElement: Satori 이미지다
      <img
        src={src.lockup}
        width={220}
        height={Math.round(220 * src.lockupRatio)}
        alt="Google Developer Groups Busan"
      />
    );
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, color: CARD_COLORS.white }}>
      {/* biome-ignore lint/performance/noImgElement: Satori 이미지다 */}
      <img src={src.mark} width={72} height={35} alt="" />
      <div style={{ display: 'flex', flexDirection: 'column', fontSize: 20, lineHeight: 1.3 }}>
        <span style={{ fontWeight: 700 }}>Google Developer Groups</span>
        <span style={{ opacity: 0.7 }}>Busan</span>
      </div>
    </div>
  );
}
