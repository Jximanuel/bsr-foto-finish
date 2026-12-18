"use client";
/**
 * Antrean unggah foto di HP wasit.
 * Foto dikompres (maks. 1280 px, ±250 KB), disimpan di IndexedDB, lalu diunggah.
 * Gagal / offline => tetap di antrean dan dikirim ulang otomatis.
 */
import imageCompression from "browser-image-compression";

export type QueueStatus = "waiting" | "uploading" | "failed";

export interface QueueItem {
  id: string;
  heatId: string;
  heatLabel: string;
  blob: Blob;
  width?: number;
  height?: number;
  createdAt: number;
}

export interface QueueState {
  id: string;
  heatId: string;
  heatLabel: string;
  status: QueueStatus;
  progress: number;
  error?: string;
  previewUrl: string;
}

const DB = "bsr-upload-queue";
const STORE = "items";

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const req = fn(t.objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

const states = new Map<string, QueueState>();
const subs = new Set<(s: QueueState[]) => void>();
let running = false;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let loaded = false;
const doneListeners = new Set<(heatId: string) => void>();

function notify() {
  const list = [...states.values()];
  subs.forEach((s) => s(list));
}

export function subscribeQueue(fn: (s: QueueState[]) => void) {
  subs.add(fn);
  fn([...states.values()]);
  init();
  return () => {
    subs.delete(fn);
  };
}

export function onUploaded(fn: (heatId: string) => void) {
  doneListeners.add(fn);
  return () => {
    doneListeners.delete(fn);
  };
}

async function init() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  window.addEventListener("online", () => kick());
  const items = await tx<QueueItem[]>("readonly", (s) => s.getAll() as IDBRequest<QueueItem[]>);
  for (const it of items) {
    if (!states.has(it.id)) {
      states.set(it.id, { id: it.id, heatId: it.heatId, heatLabel: it.heatLabel, status: "waiting", progress: 0, previewUrl: URL.createObjectURL(it.blob) });
    }
  }
  notify();
  kick();
}

function uuid() {
  return crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

async function dims(blob: Blob): Promise<{ width?: number; height?: number }> {
  try {
    const bmp = await createImageBitmap(blob);
    const d = { width: bmp.width, height: bmp.height };
    bmp.close();
    return d;
  } catch {
    return {};
  }
}

/** Ukuran foto yang disimpan: cukup untuk membaca nomor dada & urutan finish, hemat penyimpanan. */
const MAX_SIDE = 1280;
const TARGET_MB = 0.25;

/** Cadangan bila pustaka kompres gagal: kecilkan lewat canvas. */
async function shrinkWithCanvas(file: Blob): Promise<Blob | null> {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * k);
    canvas.height = Math.round(bmp.height * k);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    return await new Promise((r) => canvas.toBlob((b) => r(b), "image/jpeg", 0.72));
  } catch {
    return null;
  }
}

export async function enqueuePhoto(heatId: string, heatLabel: string, file: File) {
  await init();
  let blob: Blob = file;
  try {
    blob = await imageCompression(file, {
      maxWidthOrHeight: MAX_SIDE,
      maxSizeMB: TARGET_MB,
      useWebWorker: true,
      initialQuality: 0.75,
      fileType: "image/jpeg",
    });
  } catch (e) {
    console.warn("Kompres gagal, coba canvas", e);
    blob = (await shrinkWithCanvas(file)) ?? file;
  }
  const d = await dims(blob);
  const item: QueueItem = { id: uuid(), heatId, heatLabel, blob, ...d, createdAt: Date.now() };
  await tx("readwrite", (s) => s.put(item));
  states.set(item.id, { id: item.id, heatId, heatLabel, status: "waiting", progress: 0, previewUrl: URL.createObjectURL(blob) });
  notify();
  kick();
}

export function retryAll() {
  for (const s of states.values()) if (s.status === "failed") s.status = "waiting";
  notify();
  kick();
}

export async function removeItem(id: string) {
  await tx("readwrite", (s) => s.delete(id));
  const st = states.get(id);
  if (st) URL.revokeObjectURL(st.previewUrl);
  states.delete(id);
  notify();
}

function upload(item: QueueItem, onProgress: (p: number) => void): Promise<{ ok: boolean; status: number; error?: string }> {
  return new Promise((resolve) => {
    const fd = new FormData();
    const ext = item.blob.type === "image/png" ? "png" : item.blob.type === "image/webp" ? "webp" : "jpg";
    fd.append("file", item.blob, `foto.${ext}`);
    fd.append("clientId", item.id);
    if (item.width) fd.append("width", String(item.width));
    if (item.height) fd.append("height", String(item.height));
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `/api/heats/${item.heatId}/photos`);
    xhr.timeout = 60000;
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let error: string | undefined;
      try {
        error = JSON.parse(xhr.responseText).error;
      } catch {}
      resolve({ ok: xhr.status >= 200 && xhr.status < 300, status: xhr.status, error });
    };
    xhr.onerror = () => resolve({ ok: false, status: 0, error: "Koneksi gagal" });
    xhr.ontimeout = () => resolve({ ok: false, status: 0, error: "Waktu habis" });
    xhr.send(fd);
  });
}

export async function kick() {
  if (running) return;
  running = true;
  try {
    const items = (await tx<QueueItem[]>("readonly", (s) => s.getAll() as IDBRequest<QueueItem[]>)).sort((a, b) => a.createdAt - b.createdAt);
    let hadFailure = false;
    for (const item of items) {
      const st = states.get(item.id);
      if (!st || st.status === "failed") {
        if (st?.status === "failed") hadFailure = true;
        continue;
      }
      st.status = "uploading";
      st.progress = 0;
      st.error = undefined;
      notify();
      const res = await upload(item, (p) => {
        st.progress = p;
        notify();
      });
      if (res.ok) {
        await removeItem(item.id);
        doneListeners.forEach((l) => l(item.heatId));
      } else {
        st.status = "failed";
        st.error = res.error || `Gagal (${res.status})`;
        hadFailure = true;
        notify();
        if (res.status === 401) {
          st.error = "Sesi berakhir — login ulang, foto tetap tersimpan di antrean";
          break;
        }
        if (res.status === 0) break; // offline: hentikan putaran ini
      }
    }
    if (hadFailure) {
      if (retryTimer) clearTimeout(retryTimer);
      // coba ulang otomatis untuk yang gagal karena koneksi / server
      retryTimer = setTimeout(() => {
        for (const s of states.values()) {
          if (s.status === "failed" && !/Sesi berakhir|tidak didukung|terlalu besar|tidak ditemukan/.test(s.error ?? "")) s.status = "waiting";
        }
        notify();
        kick();
      }, 5000);
    }
  } finally {
    running = false;
  }
}
