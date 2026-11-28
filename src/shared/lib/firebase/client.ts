import { getApps, initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import { clientEnv } from '@/shared/config';

const isFirstInit = getApps().length === 0;
const app = isFirstInit
  ? initializeApp({
      apiKey: clientEnv.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: clientEnv.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: clientEnv.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      appId: clientEnv.NEXT_PUBLIC_FIREBASE_APP_ID,
    })
  : getApps()[0];

export const db = getFirestore(app);
export const auth = getAuth(app);

// 에뮬레이터 연결은 앱을 처음 만들 때 한 번만 한다(HMR에서 다시 연결하면 던진다).
if (isFirstInit && clientEnv.NEXT_PUBLIC_USE_EMULATORS) {
  connectFirestoreEmulator(db, 'localhost', 8080);
  connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
}
