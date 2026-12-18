"use client";
import { useEffect, useState } from "react";
import useSWR, { mutate, type SWRConfiguration } from "swr";
import { collection, onSnapshot, orderBy, query, where } from "firebase/firestore";
import { fetcher } from "./fetcher";
import { clientDb } from "./firebase";

type Listener = (type: string, data: Record<string, unknown>) => void;

let started = false;
let connected = false;
const listeners = new Set<Listener>();
const statusListeners = new Set<(c: boolean) => void>();
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
const seen = new Set<string>();

function setConnected(c: boolean) {
  if (connected === c) return;
  connected = c;
  statusListeners.forEach((l) => l(c));
}

function refreshAll() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    mutate((key) => typeof key === "string" && key.startsWith("/api/") && !key.startsWith("/api/bagan"));
  }, 200);
}

/** Dengarkan koleksi `live` di Firestore: tiap dokumen baru = ada perubahan → muat ulang data. */
function ensureStream() {
  if (started || typeof window === "undefined") return;
  started = true;
  const fs = clientDb();
  if (!fs) return; // tanpa konfigurasi Firebase: tetap jalan dengan polling
  const since = Date.now() - 2000;
  const q = query(collection(fs, "live"), where("at", ">", since), orderBy("at"));
  onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      setConnected(!snap.metadata.fromCache);
      let any = false;
      for (const ch of snap.docChanges()) {
        if (ch.type !== "added" || seen.has(ch.doc.id)) continue;
        seen.add(ch.doc.id);
        const data = ch.doc.data() as Record<string, unknown>;
        listeners.forEach((l) => l(String(data.type), data));
        any = true;
      }
      if (any) refreshAll();
    },
    () => setConnected(false)
  );
  window.addEventListener("online", refreshAll);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && refreshAll());
}

export function useStream(listener?: Listener) {
  const [isConnected, setIsConnected] = useState(connected);
  useEffect(() => {
    ensureStream();
    statusListeners.add(setIsConnected);
    if (listener) listeners.add(listener);
    return () => {
      statusListeners.delete(setIsConnected);
      if (listener) listeners.delete(listener);
    };
  }, [listener]);
  return isConnected;
}

/** Data dari API yang ikut diperbarui secara realtime, dengan polling cadangan. */
export function useLive<T>(url: string | null, opts?: SWRConfiguration) {
  useEffect(() => ensureStream(), []);
  return useSWR<T>(url, fetcher as (u: string) => Promise<T>, {
    refreshInterval: () => (connected ? 30000 : 5000),
    revalidateOnFocus: true,
    keepPreviousData: true,
    ...opts,
  });
}

/** Picu sinkron Bagan berkala dari browser yang terbuka (server yang memutuskan perlu jalan atau tidak). */
export function useBaganTick(enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    const tick = () => {
      if (stop || document.visibilityState !== "visible") return;
      fetch("/api/bagan/sync?tick=1", { method: "POST" }).catch(() => {});
    };
    const first = setTimeout(tick, 1500);
    const t = setInterval(tick, 15000);
    return () => {
      stop = true;
      clearTimeout(first);
      clearInterval(t);
    };
  }, [enabled]);
}
