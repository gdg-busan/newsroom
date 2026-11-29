import { TodayBoard } from '@/widgets/today-board';

export function TodayPage() {
  return (
    <div className="grid gap-6">
      <h1>오늘</h1>
      <TodayBoard />
    </div>
  );
}
