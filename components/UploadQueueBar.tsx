"use client";
import { useEffect, useState } from "react";
import { retryAll, subscribeQueue, type QueueState } from "@/lib/client/uploadQueue";

/** Banner kecil: berapa foto masih di antrean unggah HP. */
export function UploadQueueBar() {
  const [items, setItems] = useState<QueueState[]>([]);
  useEffect(() => subscribeQueue(setItems), []);
  if (!items.length) return null;
  const failed = items.filter((i) => i.status === "failed").length;
  return (
    <div className={`fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg px-4 pb-4`}>
      <div className={`flex items-center justify-between rounded-xl px-4 py-3 text-white shadow-lg ${failed ? "bg-red-600" : "bg-ink-800"}`}>
        <span>
          {items.length} foto di antrean unggah{failed ? ` · ${failed} gagal (dicoba ulang otomatis)` : "…"}
        </span>
        {failed > 0 && (
          <button onClick={retryAll} className="rounded-lg bg-white/20 px-3 py-1 font-semibold">
            Ulangi
          </button>
        )}
      </div>
    </div>
  );
}
