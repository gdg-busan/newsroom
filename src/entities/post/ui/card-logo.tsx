/**
 * 패널 왼쪽 위 GDG 로고 락업. 키트 파일이 저장소에 없어 글자로 그린다(명세 §7-1).
 * 키트 파일이 들어오면 이 컴포넌트만 이미지로 바꾼다.
 */
export function CardLogo({ color }: { color: string }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', fontSize: 22, lineHeight: 1.3, color }}>
      <span style={{ fontWeight: 700 }}>Google Developer Groups</span>
      <span style={{ opacity: 0.6 }}>Busan</span>
    </div>
  );
}
