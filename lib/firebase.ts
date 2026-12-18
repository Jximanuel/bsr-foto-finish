/**
 * Firebase Admin (hanya di server). Kredensial dari env:
 *   FIREBASE_SERVICE_ACCOUNT  = isi JSON service account (boleh base64)
 *   FIREBASE_STORAGE_BUCKET   = mis. nama-project.firebasestorage.app
 */
import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getFirestore, type Firestore } from "firebase-admin/firestore";
import { getStorage } from "firebase-admin/storage";

const g = globalThis as unknown as { _fbApp?: App; _fs?: Firestore };

function serviceAccount() {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT belum diatur (lihat .env.example)");
  const json = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const sa = JSON.parse(json) as { project_id: string; client_email: string; private_key: string };
  return { projectId: sa.project_id, clientEmail: sa.client_email, privateKey: sa.private_key.replace(/\\n/g, "\n") };
}

export function fbApp(): App {
  if (g._fbApp) return g._fbApp;
  const existing = getApps()[0];
  if (existing) return (g._fbApp = existing);
  const sa = serviceAccount();
  g._fbApp = initializeApp({
    credential: cert(sa),
    projectId: sa.projectId,
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || `${sa.projectId}.firebasestorage.app`,
  });
  return g._fbApp;
}

export function db(): Firestore {
  if (g._fs) return g._fs;
  const fs = getFirestore(fbApp());
  fs.settings({ ignoreUndefinedProperties: true });
  return (g._fs = fs);
}

export function bucket() {
  return getStorage(fbApp()).bucket();
}
