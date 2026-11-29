import { EventDetail } from '@/widgets/event-detail';
import { EventSurveyDashboard } from '@/widgets/survey-dashboard';

export function EventDetailPage({ id }: { id: string }) {
  return <EventDetail key={id} id={id} surveyDashboard={<EventSurveyDashboard eventId={id} />} />;
}
