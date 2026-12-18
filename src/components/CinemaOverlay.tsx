import type { StorySample } from '../types/story';

interface CinemaOverlayProps {
  sample: StorySample;
  showSubtitles: boolean;
  letterbox: boolean;
  dockCollapsed: boolean;
}

/**
 * Live semantic DOM cinema overlay (letterbox bars, fade/flash transitions, quiet clock stamp,
 * opening/closing title card, and timed Indonesian narrator subtitles).
 * Uses zero backdrop-blur over WebGL for consistent frame pacing.
 */
export function CinemaOverlay({
  sample,
  showSubtitles,
  letterbox,
  dockCollapsed,
}: CinemaOverlayProps) {
  const { subtitle, titleCard, fadeBlack, flashWhite, clockLabel } = sample;
  const subtitleVisible = showSubtitles && subtitle && subtitle.opacity > 0.005;
  const titleVisible = titleCard && titleCard.opacity > 0.005;
  const clockOpacity = Math.max(0, 1 - fadeBlack * 1.15) * 0.92;

  return (
    <div className="fixed inset-0 z-[6] pointer-events-none select-none overflow-hidden">
      {/* Soft top contrast gradient behind opening title card over bright sky */}
      {titleVisible && titleCard.placement === 'upper' && (
        <div
          aria-hidden="true"
          className={`fixed inset-x-0 h-[44vh] bg-gradient-to-b from-[#050608]/60 via-[#050608]/32 to-transparent ${
            letterbox ? 'top-[7vh]' : 'top-0'
          }`}
          style={{ opacity: titleCard.opacity }}
        />
      )}

      {/* Wide bottom scrim behind narrator subtitle */}
      {subtitleVisible && (
        <div
          aria-hidden="true"
          className={`fixed inset-x-0 bottom-0 bg-gradient-to-t from-[#050608]/90 via-[#050608]/62 to-transparent ${
            dockCollapsed ? 'h-[34vh]' : 'h-[52vh]'
          }`}
          style={{ opacity: subtitle.opacity }}
        />
      )}

      {/* Quiet top-right in-story clock readout (unboxed, zero pills) */}
      {clockLabel && clockOpacity > 0.01 && (
        <div
          aria-hidden="true"
          className={`fixed right-6 z-[7] font-mono tabular-nums text-sm sm:text-base font-medium tracking-wider text-[#f8f5ee] [text-shadow:0_2px_10px_rgba(0,0,0,0.88)] ${
            letterbox ? 'top-[calc(7vh+14px)]' : 'top-5'
          }`}
          style={{ opacity: clockOpacity }}
        >
          {clockLabel}
        </div>
      )}

      {/* Pale warm flash transition */}
      {flashWhite > 0.004 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[8] bg-[#fff7e8]"
          style={{ opacity: flashWhite }}
        />
      )}

      {/* Fade-to-black transition (closing centered title card renders above) */}
      {fadeBlack > 0.004 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[9] bg-[#050608]"
          style={{ opacity: fadeBlack }}
        />
      )}

      {/* Opening / closing title card */}
      {titleVisible && (
        <div
          className={`fixed inset-x-0 z-[10] flex flex-col items-center text-center px-6 ${
            titleCard.placement === 'upper'
              ? letterbox
                ? 'top-[calc(7vh+11vh)]'
                : 'top-[17vh]'
              : dockCollapsed
                ? 'top-1/2 -translate-y-1/2'
                : 'top-[38%] -translate-y-1/2'
          }`}
          style={{ opacity: titleCard.opacity }}
        >
          {titleCard.eyebrow && (
            <p className="font-mono text-xs sm:text-sm font-medium tracking-[0.14em] text-amber-300/95 mb-2 [text-shadow:0_2px_12px_rgba(0,0,0,0.85)]">
              {titleCard.eyebrow}
            </p>
          )}
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white [text-shadow:0_4px_24px_rgba(0,0,0,0.85)]">
            {titleCard.title}
          </h2>
          {titleCard.subtitle && (
            <p className="mt-2.5 text-sm sm:text-base text-[#f1f0ec]/92 max-w-xl [text-shadow:0_2px_14px_rgba(0,0,0,0.88)]">
              {titleCard.subtitle}
            </p>
          )}
        </div>
      )}

      {/* Timed narrator monologue subtitle */}
      {subtitleVisible && (
        <div
          aria-live="polite"
          className={`fixed inset-x-0 z-[10] flex justify-center px-6 transition-[bottom] duration-200 ease-out ${
            dockCollapsed
              ? letterbox
                ? 'bottom-[calc(7vh+24px)]'
                : 'bottom-12'
              : 'bottom-[244px]'
          }`}
          style={{ opacity: subtitle.opacity }}
        >
          <p className="max-w-3xl text-center text-base sm:text-[19px] leading-snug font-medium text-[#f8f7f4] [text-shadow:0_1px_3px_rgba(0,0,0,1),0_3px_16px_rgba(0,0,0,0.98),0_0_10px_rgba(0,0,0,0.85)]">
            {subtitle.text}
          </p>
        </div>
      )}

      {/* Subtle cinema letterbox bars */}
      {letterbox && (
        <>
          <div aria-hidden="true" className="hidden sm:block fixed inset-x-0 top-0 z-[11] h-[7vh] bg-[#050608]" />
          <div aria-hidden="true" className="hidden sm:block fixed inset-x-0 bottom-0 z-[11] h-[7vh] bg-[#050608]" />
        </>
      )}
    </div>
  );
}
