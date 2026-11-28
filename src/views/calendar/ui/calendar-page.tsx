import { MetaConnectionWarning } from '@/features/manage-settings';
import { PublishCalendar } from '@/widgets/publish-calendar';

export function CalendarPage() {
  return (
    <>
      <MetaConnectionWarning />
      <PublishCalendar />
    </>
  );
}
