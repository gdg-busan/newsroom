import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { serverEnv } from '@/shared/config/env.server';

function adminApp() {
  return (
    getApps()[0] ??
    initializeApp({ credential: cert(JSON.parse(serverEnv().FIREBASE_SERVICE_ACCOUNT_JSON)) })
  );
}

export const adminDb = () => getFirestore(adminApp());
export const adminAuth = () => getAuth(adminApp());
