export interface ScanOverlayProps {
  hint: string;
}

export function ScanOverlay({ hint }: ScanOverlayProps) {
  return (
    <>
      {/* Centre scan zone overlay matching the 84% x 84% crop sampled for the worker (fits QR & 1D barcodes) */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
        <div className="h-[84%] w-[84%] rounded-xl border-2 border-emerald-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]" />
      </div>
      <p className="absolute right-0 bottom-2 left-0 text-center text-xs font-medium text-white drop-shadow">
        {hint}
      </p>
    </>
  );
}
