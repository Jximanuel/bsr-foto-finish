"use client";
import { useEffect, useRef, useState } from "react";
import type { PhotoT } from "@/lib/client/types";
import { clock } from "@/lib/client/format";

/** Foto besar + layar penuh dengan zoom (scroll / dobel-klik) dan geser (seret). Foto tidak dikompres ulang. */
export function PhotoViewer({
  photos,
  index,
  setIndex,
  fullscreen,
  setFullscreen,
}: {
  photos: PhotoT[];
  index: number;
  setIndex: (i: number) => void;
  fullscreen: boolean;
  setFullscreen: (v: boolean) => void;
}) {
  const p = photos[index];
  if (!photos.length) {
    return <div className="flex h-[60vh] items-center justify-center rounded-xl bg-ink-100 text-ink-400">Belum ada foto untuk seri ini</div>;
  }
  return (
    <div>
      <div className="relative flex h-[68vh] items-center justify-center overflow-hidden rounded-xl bg-ink-900">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={p.url} alt="" onClick={() => setFullscreen(true)} className="max-h-full max-w-full cursor-zoom-in object-contain" />
        {photos.length > 1 && (
          <>
            <NavBtn side="left" onClick={() => setIndex((index - 1 + photos.length) % photos.length)} />
            <NavBtn side="right" onClick={() => setIndex((index + 1) % photos.length)} />
          </>
        )}
        <div className="absolute left-2 top-2 rounded bg-black/60 px-2 py-1 text-sm text-white">
          Foto {index + 1}/{photos.length} · {p.uploadedBy} · {clock(p.uploadedAt)}
        </div>
        <div className="absolute right-2 top-2 rounded bg-black/60 px-2 py-1 text-sm text-white">Klik untuk layar penuh</div>
      </div>
      {photos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
          {photos.map((ph, i) => (
            <button key={ph._id} onClick={() => setIndex(i)} className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 ${i === index ? "border-track-600" : "border-transparent opacity-70"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={ph.url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {fullscreen && <Fullscreen photos={photos} index={index} setIndex={setIndex} onClose={() => setFullscreen(false)} />}
    </div>
  );
}

function NavBtn({ side, onClick }: { side: "left" | "right"; onClick: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`absolute top-1/2 -translate-y-1/2 ${side === "left" ? "left-2" : "right-2"} rounded-full bg-black/50 px-4 py-3 text-2xl text-white hover:bg-black/70`}
    >
      {side === "left" ? "‹" : "›"}
    </button>
  );
}

function Fullscreen({ photos, index, setIndex, onClose }: { photos: PhotoT[]; index: number; setIndex: (i: number) => void; onClose: () => void }) {
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number; px: number; py: number; moved: boolean } | null>(null);
  const p = photos[index];

  useEffect(() => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex select-none items-center justify-center overflow-hidden bg-black"
      onWheel={(e) => {
        const next = Math.min(8, Math.max(1, scale * (e.deltaY < 0 ? 1.2 : 1 / 1.2)));
        setScale(next);
        if (next === 1) setPos({ x: 0, y: 0 });
      }}
      onPointerDown={(e) => {
        drag.current = { x: e.clientX, y: e.clientY, px: pos.x, py: pos.y, moved: false };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x;
        const dy = e.clientY - d.y;
        if (Math.abs(dx) + Math.abs(dy) > 4) d.moved = true;
        if (scale > 1) setPos({ x: d.px + dx, y: d.py + dy });
      }}
      onPointerUp={() => {
        drag.current = null;
      }}
      onDoubleClick={(e) => {
        if (scale > 1) {
          setScale(1);
          setPos({ x: 0, y: 0 });
        } else {
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const s = 3;
          setScale(s);
          setPos({ x: (rect.width / 2 - e.clientX) * (s - 1), y: (rect.height / 2 - e.clientY) * (s - 1) });
        }
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={p.url}
        alt=""
        draggable={false}
        className="max-h-full max-w-full"
        style={{ transform: `translate(${pos.x}px, ${pos.y}px) scale(${scale})`, cursor: scale > 1 ? "grab" : "zoom-in", transition: drag.current ? "none" : "transform 0.12s" }}
      />
      <div className="absolute left-3 top-3 rounded bg-black/60 px-3 py-1.5 text-white">
        Foto {index + 1}/{photos.length} · zoom {Math.floor(scale * 100)}% · scroll/dobel-klik = zoom, seret = geser
      </div>
      <button onClick={onClose} onPointerDown={(e) => e.stopPropagation()} className="absolute right-3 top-3 rounded-full bg-white/20 px-4 py-2 text-lg text-white hover:bg-white/30">
        ✕ Tutup (Esc)
      </button>
      {photos.length > 1 && (
        <>
          <span onPointerDown={(e) => e.stopPropagation()}>
            <NavBtn side="left" onClick={() => setIndex((index - 1 + photos.length) % photos.length)} />
          </span>
          <span onPointerDown={(e) => e.stopPropagation()}>
            <NavBtn side="right" onClick={() => setIndex((index + 1) % photos.length)} />
          </span>
        </>
      )}
    </div>
  );
}
