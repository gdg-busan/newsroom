import { EventDetail } from '@/widgets/event-detail';

export function EventDetailPage({ id }: { id: string }) {
  return <EventDetail key={id} id={id} />;
}
