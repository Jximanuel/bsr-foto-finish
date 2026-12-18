import { NextResponse } from "next/server";
import { handler, HttpError, isId, requireSession } from "@/lib/api";
import { addLog, all, byOrder, get, write, type EntryDoc, type Op } from "@/lib/store";
import { emit } from "@/lib/bus";
import { displayTime, parseTime, REMARKS } from "@/lib/time";
import { pushHeatToBagan } from "@/lib/bagan";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

interface RowInput {
  _id: string;
  time?: string | null;
  remark?: string | null;
}

/**
 * Simpan waktu & KET., lalu langsung kirim ke Bagan.
 * Body: { rows: [{ _id, time?, remark? }] } — hanya baris yang berubah.
 */
export const PATCH = handler(async (req: Request, { params }: Ctx) => {
  const s = await requireSession(["admin"]); // hanya admin yang mengisi waktu & KET.
  const { id } = await params;
  const heat = isId(id) ? get("heats", id) : undefined;
  if (!heat) throw new HttpError(404, "Seri tidak ditemukan");

  const body = (await req.json()) as { rows?: RowInput[] };
  const rows = Array.isArray(body.rows) ? body.rows : [];
  // salinan yang bisa diubah; disimpan sekaligus di akhir
  const entries: EntryDoc[] = all("entries").filter((x) => x.heatId === id).map((x) => ({ ...x }));
  const byId = new Map(entries.map((e) => [e._id, e]));
  const touchedIds = new Set<string>();
  const errors: { _id: string; error: string }[] = [];
  const changes: string[] = [];

  for (const r of rows) {
    const e = byId.get(r._id);
    if (!e) {
      errors.push({ _id: r._id, error: "Baris tidak ditemukan di seri ini" });
      continue;
    }
    const label = `Lint ${e.lane ?? "-"} #${e.bib}`;
    let touched = false;
    if (r.time !== undefined) {
      const t = (r.time ?? "").trim();
      if (!t) {
        if (e.timeRaw) changes.push(`${label}: ${displayTime(e.timeRaw)} → (kosong)`);
        e.timeRaw = null;
        e.timeCs = null;
        touched = true;
      } else {
        const p = parseTime(t);
        if (!p.ok) {
          errors.push({ _id: r._id, error: `${label}: ${p.error}` });
          continue;
        }
        if (e.timeCs !== p.cs || e.timeRaw !== p.raw) {
          changes.push(`${label}: ${displayTime(e.timeRaw) || "(kosong)"} → ${displayTime(p.raw)}`);
          e.timeCs = p.cs;
          e.timeRaw = p.raw;
          touched = true;
        }
      }
    }
    if (r.remark !== undefined) {
      const rm = r.remark && (REMARKS as readonly string[]).includes(r.remark) ? r.remark : null;
      if ((e.remark ?? null) !== rm) {
        changes.push(`${label}: KET ${e.remark ?? "-"} → ${rm ?? "-"}`);
        e.remark = rm as EntryDoc["remark"];
        touched = true;
      }
    }
    // Seperti di Bagan: waktu dan KET. (DNS/DNF/DQ) tidak boleh terisi bersamaan.
    if (e.timeRaw && e.remark) {
      const remarkJustSet = r.remark !== undefined && r.remark !== null && r.remark !== "";
      if (remarkJustSet) {
        e.timeRaw = null;
        e.timeCs = null;
      } else {
        changes.push(`${label}: KET ${e.remark} → - (diganti waktu)`);
        e.remark = null;
      }
      touched = true;
    }
    if (touched) {
      e.baganPending = true;
      touchedIds.add(e._id);
    }
  }

  if (errors.length) return NextResponse.json({ error: "Ada isian yang tidak valid", errors }, { status: 422 });

  const ops: Op[] = entries
    .filter((e) => touchedIds.has(e._id))
    .map((e) => ({ coll: "entries", id: e._id, set: { timeRaw: e.timeRaw ?? null, timeCs: e.timeCs ?? null, remark: e.remark ?? null, baganPending: true } }));
  await write(ops);
  if (changes.length) {
    await addLog(id, s.name, "edit_time", changes.join("; "));
    await emit({ type: "heat.updated", heatId: id, by: s.name });
  }

  // Kirim langsung ke Bagan; jika gagal tetap tersimpan di sini dan dicoba ulang otomatis.
  const bagan = await pushHeatToBagan(id);
  const fresh = all("entries").filter((x) => x.heatId === id).sort(byOrder);
  return NextResponse.json({ ok: true, entries: fresh, bagan });
});
