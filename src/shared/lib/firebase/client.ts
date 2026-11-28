import { type FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { type Auth, connectAuthEmulator, getAuth } from 'firebase/auth';
import { connectFirestoreEmulator, type Firestore, getFirestore } from 'firebase/firestore';
import { getClientEnv } from '@/shared/config';

let instances: { app: FirebaseApp; db: Firestore; auth: Auth } | undefined;

// 처음 부를 때 환경 변수를 검사하고 앱을 만든다. import만으로는 아무것도 하지 않는다.
function init() {
  if (instances) return instances;
  const env = getClientEnv();
  const isFirstInit = getApps().length === 0;
  const app = isFirstInit
    ? initializeApp({
        apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
        projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
      })
    : getApps()[0];
  const db = getFirestore(app);
  const auth = getAuth(app);
  // 에뮬레이터 연결은 앱을 처음 만들 때 한 번만 한다(HMR에서 다시 연결하면 던진다).
  if (isFirstInit && env.NEXT_PUBLIC_USE_EMULATORS === '1') {
    connectFirestoreEmulator(db, 'localhost', 8080);
    connectAuthEmulator(auth, 'http://localhost:9099', { disableWarnings: true });
  }
  instances = { app, db, auth };
  return instances;
}

export const getDb = () => init().db;
export const getClientAuth = () => init().auth;
