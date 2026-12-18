"use client";
import { getApps, initializeApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";

let fs: Firestore | null = null;

/** Firestore di browser — hanya untuk mendengarkan sinyal realtime (koleksi `live`). */
export function clientDb(): Firestore | null {
  if (fs) return fs;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  if (!projectId || !apiKey) return null;
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey,
      projectId,
      authDomain: `${projectId}.firebaseapp.com`,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    });
  fs = getFirestore(app);
  return fs;
}
