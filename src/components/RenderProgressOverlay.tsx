import type { OfflineRenderProgress } from '../types/studio';

interface RenderProgressOverlayProps {
  progress: OfflineRenderProgress;
  onCancel: () => void;
}

function formatEta(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 1) return null;
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `±${rounded} dtk`;
  const mins = Math.floor(rounded / 60);
  const rem = rounded % 60;
  return rem > 0 ? `±${mins} mnt ${rem} dtk` : `±${mins} mnt`;
}

export function RenderProgressOverlay({ progress, onCancel }: RenderProgressOverlayProps) {
  const ratio = Math.min(1, Math.max(0, progress.ratio));
  const pct = Math.round(ratio * 100);
  const eta = formatEta(progress.etaSeconds);
  const showFrames = progress.totalFrames > 1;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-6 left-1/2 -translate-x-1/2 z-30 w-[min(540px,92vw)] bg-[#0e1116]/95 border border-white/12 rounded-xl px-5 py-4 shadow-2xl"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs font-medium text-white truncate">{progress.label}</span>
            <span className="font-mono tabular-nums text-[11px] text-neutral-300 whitespace-nowrap shrink-0">
              {showFrames ? `${progress.frame} / ${progress.totalFrames} · ` : ''}
              {pct}%{eta ? ` · ${eta}` : ''}
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full w-full bg-amber-500 origin-left transition-transform duration-100 ease-linear"
              style={{ transform: `scaleX(${ratio})` }}
            />
          </div>
        </div>

        <button
          type="button"
          onClick={onCancel}
          className="px-3 py-1.5 text-xs font-medium text-neutral-200 bg-white/[0.08] hover:bg-white/[0.16] hover:text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          Batalkan
        </button>
      </div>
    </div>
  );
}
