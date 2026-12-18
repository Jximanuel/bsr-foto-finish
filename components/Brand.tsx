/** Logo kecil: kotak lintasan + "BSR". */
export function BrandMark({ size = 36 }: { size?: number }) {
  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-xl bg-track-600 font-display font-extrabold text-white shadow-[inset_0_-2px_0_rgb(0_0_0/0.15)]"
      style={{ width: size, height: size, fontSize: size * 0.42 }}
      aria-hidden
    >
      <span className="absolute inset-0 opacity-30" style={{ backgroundImage: "repeating-linear-gradient(180deg, transparent 0 5px, #fff 5px 6px)" }} />
      <span className="relative tracking-tight">BSR</span>
    </span>
  );
}

export function BrandTitle({ sub }: { sub?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <BrandMark />
      <span className="leading-none">
        <span className="block font-display text-lg font-bold tracking-wide text-white">BENTENG SPIRIT RUN 2026</span>
        {sub && <span className="block text-xs font-medium uppercase tracking-[0.18em] text-track-300">{sub}</span>}
      </span>
    </span>
  );
}

/** Garis lintasan tipis di bawah header. */
export function LaneStripe() {
  return <div className="lanes h-1 w-full" aria-hidden />;
}
