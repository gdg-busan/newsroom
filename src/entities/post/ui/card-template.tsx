import type { CardLayout } from '../model/card-layout';
import { CoverCard, DdayCard } from './card/covers';
import {
  BodyCard,
  CtaCard,
  InfoCard,
  PhotoCard,
  PhotoClosingCard,
  PhotoCoverCard,
} from './card/panels';
import type { CardProps } from './card/parts';

export { CARD_SIZE, type CardProps } from './card/parts';

const LAYOUTS: Record<CardLayout, (p: CardProps) => React.ReactElement> = {
  cover: CoverCard,
  body: BodyCard,
  info: InfoCard,
  dday: DdayCard,
  cta: CtaCard,
  photoCover: PhotoCoverCard,
  photo: PhotoCard,
  photoClosing: PhotoClosingCard,
};

/**
 * 인스타 카드 한 장. 테마 프레임 위에 틀(`layout`)마다 다른 모양을 그린다(명세 §5.2·§5.3).
 * Satori가 그리므로 인라인 스타일과 flex만 쓰고, 겹치는 도형은 absolute로 둔다.
 */
export function CardTemplate({ layout, ...props }: CardProps & { layout: CardLayout }) {
  const Layout = LAYOUTS[layout];
  return <Layout {...props} />;
}
