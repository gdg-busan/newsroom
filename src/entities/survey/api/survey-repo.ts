import { collection, doc, onSnapshot } from 'firebase/firestore';
import { getDb } from '@/shared/lib/firebase';
import {
  type Survey,
  type SurveyOverview,
  surveyOverviewSchema,
  surveySchema,
} from '../model/schema';

type OnData<T> = (data: T) => void;
type OnError = (e: Error) => void;

/** 깨진 문서는 건너뛰고 id만 로그에 남긴다. */
function parseSurvey(id: string, data: unknown): Survey | null {
  const parsed = surveySchema.safeParse({ ...(data as object), eventId: id });
  if (!parsed.success) console.error('깨진 설문 문서를 건너뜁니다', id);
  return parsed.success ? parsed.data : null;
}

/** 문서가 없거나 깨졌으면 `null`. */
export function subscribeSurvey(eventId: string, onData: OnData<Survey | null>, onError: OnError) {
  return onSnapshot(
    doc(getDb(), 'surveys', eventId),
    (snap) => onData(snap.exists() ? parseSurvey(snap.id, snap.data()) : null),
    onError,
  );
}

export function subscribeSurveys(onData: OnData<Survey[]>, onError: OnError) {
  return onSnapshot(
    collection(getDb(), 'surveys'),
    (snap) =>
      onData(
        snap.docs.flatMap((d) => {
          const s = parseSurvey(d.id, d.data());
          return s ? [s] : [];
        }),
      ),
    onError,
  );
}

/** 문서가 없거나 깨졌으면 `null`. */
export function subscribeSurveyOverview(onData: OnData<SurveyOverview | null>, onError: OnError) {
  return onSnapshot(
    doc(getDb(), 'surveyOverview', 'latest'),
    (snap) => {
      if (!snap.exists()) return onData(null);
      const parsed = surveyOverviewSchema.safeParse(snap.data());
      if (!parsed.success) console.error('깨진 설문 종합 문서를 건너뜁니다', snap.id);
      onData(parsed.success ? parsed.data : null);
    },
    onError,
  );
}
