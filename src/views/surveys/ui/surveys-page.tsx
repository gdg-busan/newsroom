import { SurveyOverview } from '@/widgets/survey-dashboard';

export function SurveysPage() {
  return (
    <div className="grid gap-6">
      <h1>만족도</h1>
      <SurveyOverview />
    </div>
  );
}
