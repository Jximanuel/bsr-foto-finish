"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { mutate } from "swr";
import { displayTime, parseTime } from "@/lib/time";
import { api, ApiError } from "./fetcher";
import type { EntryT } from "./types";

export interface RowForm {
  time: string;
  remark: string;
}

const toForm = (e: EntryT): RowForm => ({ time: displayTime(e.timeRaw), remark: e.remark ?? "" });

export interface SaveResult {
  ok: boolean;
  text: string;
}

/**
 * Form waktu & KET. per baris. Data server (termasuk dari Bagan) tidak menimpa baris yang sedang diedit.
 * Yang dikirim hanya kolom yang berubah.
 */
export function useResultsForm(entries: EntryT[] | undefined, heatId: string) {
  const base = useRef<Record<string, RowForm>>({});
  const [form, setForm] = useState<Record<string, RowForm>>({});
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    base.current = {};
    setForm({});
    setDirty(new Set());
    setRowErr({});
  }, [heatId]);

  useEffect(() => {
    if (!entries) return;
    const nb: Record<string, RowForm> = {};
    for (const e of entries) nb[e._id] = toForm(e);
    base.current = nb;
    setForm((prev) => {
      const out: Record<string, RowForm> = {};
      for (const e of entries) out[e._id] = dirtyRef.current.has(e._id) && prev[e._id] ? prev[e._id] : nb[e._id];
      return out;
    });
  }, [entries]);

  const update = useCallback((id: string, patch: Partial<RowForm>) => {
    // Waktu dan KET. saling menggantikan (sama seperti Bagan)
    if (patch.time !== undefined && patch.time.trim()) patch = { ...patch, remark: "" };
    if (patch.remark) patch = { ...patch, time: "" };
    setForm((f) => ({ ...f, [id]: { ...f[id], ...patch } }));
    setDirty((d) => new Set(d).add(id));
    setRowErr((r) => {
      if (!r[id]) return r;
      const n = { ...r };
      delete n[id];
      return n;
    });
  }, []);

  const save = useCallback(async (): Promise<SaveResult> => {
    const rows: { _id: string; time?: string; remark?: string | null }[] = [];
    const errors: Record<string, string> = {};
    for (const [id, f] of Object.entries(form)) {
      const b = base.current[id];
      if (!b) continue;
      const row: { _id: string; time?: string; remark?: string | null } = { _id: id };
      if (f.time.trim() !== b.time) {
        if (f.time.trim()) {
          const p = parseTime(f.time);
          if (!p.ok) errors[id] = p.error;
        }
        row.time = f.time.trim();
      }
      if (f.remark !== b.remark) row.remark = f.remark || null;
      if (row.time !== undefined || row.remark !== undefined) rows.push(row);
    }
    setRowErr(errors);
    if (Object.keys(errors).length) return { ok: false, text: "Perbaiki waktu yang merah (wajib 2 desimal, mis. 12,90)." };
    if (!rows.length) return { ok: true, text: "Tidak ada perubahan." };
    setSaving(true);
    try {
      const res = await api<{ entries: EntryT[]; bagan: { ok: boolean; sent: number; error?: string } }>(`/api/heats/${heatId}/entries`, {
        method: "PATCH",
        json: { rows },
      });
      const nb: Record<string, RowForm> = {};
      for (const e of res.entries) nb[e._id] = toForm(e);
      base.current = nb;
      setForm(nb);
      setDirty(new Set());
      mutate(`/api/heats/${heatId}`);
      return res.bagan.ok
        ? { ok: true, text: `✓ Tersimpan & terkirim ke Bagan (${rows.length} baris)` }
        : { ok: false, text: `Tersimpan di sini, tapi BELUM terkirim ke Bagan: ${res.bagan.error}. Dicoba ulang otomatis.` };
    } catch (e) {
      if (e instanceof ApiError && Array.isArray((e.data as { errors?: unknown[] })?.errors)) {
        const map: Record<string, string> = {};
        for (const x of (e.data as { errors: { _id: string; error: string }[] }).errors) map[x._id] = x.error;
        setRowErr(map);
      }
      return { ok: false, text: (e as Error).message };
    } finally {
      setSaving(false);
    }
  }, [form, heatId]);

  return { form, update, save, saving, rowErr, dirtyCount: dirty.size };
}

/** Pindah fokus ke input waktu berikutnya (Enter). */
export function focusNextTime(current: HTMLElement | null) {
  const all = Array.from(document.querySelectorAll<HTMLInputElement>("input[data-time-input]"));
  const i = all.findIndex((x) => x === current);
  all[i + 1]?.focus();
}
