import { confirmedPublicInfo, type Event, type PublicFieldKey } from '@/entities/event';
import { type EventStage, stageLabel } from '@/entities/post';

/** 행사 글의 재료. 공개 확정 정보와 목적·회고·만족도·앨범 링크만 쓰고 `EventOps`는 받지 않는다. */
export function buildEventMaterial(
  event: Event,
  stage: EventStage,
  /** 카운트다운의 D-값. */
  day?: number,
): {
  material: string;
  info: Partial<Record<PublicFieldKey, string>>;
  usedFields: PublicFieldKey[];
  /** 검사가 글에 써도 되는 링크로 받는 값. 후기 단계의 앨범 링크다. */
  allowedUrls: string[];
} {
  const info = confirmedPublicInfo(event);
  const album = stage === 'review' ? event.review.albumUrl.trim() : '';
  const lines = [
    `단계: ${stageLabel(stage, day)}`,
    event.purpose && `행사 목적: ${event.purpose}`,
    stage === 'review' && event.retro && `회고: ${event.retro}`,
    stage === 'review' && event.surveySummary && `만족도 요약: ${event.surveySummary}`,
    album && `앨범 링크: ${album}`,
  ].filter((l): l is string => !!l);
  return {
    material: lines.join('\n'),
    info,
    usedFields: Object.keys(info) as PublicFieldKey[],
    allowedUrls: album ? [album] : [],
  };
}
