import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  addDoc,
  setDoc,
  serverTimestamp,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AlertLog, FarmerProfile } from '../types';

const app = initializeApp(firebaseConfig);
export const db = getFirestoreWithDbId(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

import { getFirestore } from 'firebase/firestore';
function getFirestoreWithDbId(firebaseApp: ReturnType<typeof initializeApp>, dbId: string) {
  return getFirestore(firebaseApp, dbId);
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export async function signInFarmerWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutFarmer() {
  return signOut(auth);
}

function sanitizeString(val: string, maxLen: number, minLen = 0, fallback = ''): string {
  const clean = (val || fallback).trim().slice(0, maxLen);
  if (clean.length < minLen) {
    return fallback.slice(0, maxLen);
  }
  return clean;
}

export async function loadFarmerProfileFromFirestore(uid: string): Promise<FarmerProfile | null> {
  const path = `farmers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'farmers', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      id: uid,
      name: String(d.name || 'Farmer'),
      district: String(d.district || 'Thanjavur'),
      village: String(d.village || 'Kumbakonam'),
      phone: String(d.phone || '+91 98421 44120'),
      cropType: String(d.cropType || 'Rice (Samba / Ponni)'),
      soilType: String(d.soilType || 'Alluvial Delta Clay'),
      sowingDate: String(d.sowingDate || '2026-09-18'),
      growthStage: String(d.growthStage || 'Active Tillering (Day 62)'),
      farmAreaAcres: Number(d.farmAreaAcres || 4.5),
      season: String(d.season || 'Samba / Rabi (Oct–Feb)'),
      bioNote: String(d.bioNote || ''),
      preferredLanguage: (d.preferredLanguage || 'Tamil') as FarmerProfile['preferredLanguage'],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveFarmerProfileToFirestore(
  uid: string,
  profile: FarmerProfile
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = `farmers/${uid}`;
  try {
    const ref = doc(db, 'farmers', uid);
    const existingSnap = await getDoc(ref);
    const payload = {
      uid,
      name: sanitizeString(profile.name, 80, 1, 'Selvamurugan K.'),
      district: sanitizeString(profile.district, 60, 2, 'Thanjavur'),
      village: sanitizeString(profile.village, 80, 1, 'Kumbakonam'),
      phone: sanitizeString(profile.phone, 24, 6, '+91 98421 44120'),
      cropType: sanitizeString(profile.cropType, 80, 2, 'Rice (Samba / Ponni)'),
      soilType: sanitizeString(profile.soilType, 80, 2, 'Alluvial Delta Clay'),
      sowingDate: sanitizeString(profile.sowingDate, 20, 4, '2026-09-18'),
      growthStage: sanitizeString(profile.growthStage, 80, 2, 'Active Tillering (Day 62)'),
      farmAreaAcres: Math.min(10000, Math.max(0.1, Number(profile.farmAreaAcres) || 1)),
      season: sanitizeString(profile.season, 60, 2, 'Samba / Rabi (Oct–Feb)'),
      bioNote: sanitizeString(profile.bioNote, 280, 0, ''),
      preferredLanguage: sanitizeString(profile.preferredLanguage, 24, 2, 'Tamil'),
      updatedAt: serverTimestamp(),
      ...(existingSnap.exists()
        ? { createdAt: existingSnap.data().createdAt }
        : { createdAt: serverTimestamp() }),
    };
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveFarmerAlertToFirestore(
  uid: string,
  alert: Pick<AlertLog, 'channel' | 'recipient' | 'language' | 'message' | 'status'>
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid) return;
  const path = 'farmer_alerts';
  try {
    const channel =
      alert.channel === 'WhatsApp' || alert.channel === 'SMS' || alert.channel === 'Mobile App'
        ? alert.channel
        : 'SMS';
    await addDoc(collection(db, 'farmer_alerts'), {
      uid,
      channel,
      recipient: sanitizeString(alert.recipient, 32, 4, '+91 98421 44120'),
      language: sanitizeString(alert.language, 24, 2, 'Tamil'),
      message: sanitizeString(alert.message, 1000, 1, 'Uzhavan World Alert'),
      status: sanitizeString(alert.status, 64, 2, 'Dispatched'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeToFarmerAlerts(
  uid: string,
  onAlerts: (alerts: AlertLog[]) => void
): () => void {
  const path = 'farmer_alerts';
  const q = query(
    collection(db, 'farmer_alerts'),
    where('uid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(20)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const list: AlertLog[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt?.toDate ? d.createdAt.toDate() : new Date();
        return {
          id: docSnap.id,
          channel: (d.channel || 'SMS') as AlertLog['channel'],
          recipient: String(d.recipient || ''),
          language: (d.language || 'Tamil') as AlertLog['language'],
          message: String(d.message || ''),
          status: String(d.status || 'Dispatched'),
          sentAt: ts.toLocaleString('en-IN', {
            month: 'short',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
      });
      onAlerts(list);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}
