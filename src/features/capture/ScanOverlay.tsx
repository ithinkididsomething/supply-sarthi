export interface ScanOverlayProps {
  hint: string;
}

export function ScanOverlay({ hint }: ScanOverlayProps) {
  return (
    <>
      {/* Wide 94% x 94% scan zone overlay matching the worker crop (forgiving for close-range & shaky hands) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-2">
        <div className="h-[94%] w-[94%] rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]" />
      </div>
      <p className="absolute right-0 bottom-2 left-0 text-center text-xs font-medium text-white drop-shadow">
        {hint}
      </p>
    </>
  );
}
