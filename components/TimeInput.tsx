"use client";
import { useState } from "react";
import { parseTime } from "@/lib/time";

/** Input waktu: divalidasi (wajib 2 desimal), tidak pernah dibulatkan. */
export function TimeInput({ value, onChange, onEnter, className = "" }: { value: string; onChange: (v: string) => void; onEnter?: () => void; className?: string }) {
  const [touched, setTouched] = useState(false);
  const p = value.trim() ? parseTime(value) : null;
  const err = touched && p && !p.ok ? p.error : null;
  return (
    <div className="w-full">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        spellCheck={false}
        placeholder="12,98"
        value={value}
        data-time-input
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.,:]/g, ""))}
        onBlur={() => setTouched(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            setTouched(true);
            onEnter?.();
          }
        }}
        className={`w-full rounded-lg border px-2 py-2 font-mono text-lg tabular-nums outline-none focus:ring-2 ${
          err ? "border-red-500 bg-red-50 focus:ring-red-300" : "border-ink-300 focus:ring-track-300"
        } ${className}`}
      />
      {err && <div className="mt-0.5 text-xs leading-tight text-red-600">{err}</div>}
    </div>
  );
}
