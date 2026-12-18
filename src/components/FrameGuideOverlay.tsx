import { useEffect, useState } from 'react';
import type { RenderResolutionSpec } from '../types/studio';

interface FrameGuideOverlayProps {
  resolution: RenderResolutionSpec;
}

interface ViewportSize {
  vw: number;
  vh: number;
}

export function FrameGuideOverlay({ resolution }: FrameGuideOverlayProps) {
  const [viewport, setViewport] = useState<ViewportSize>(() => ({
    vw: Math.max(1, window.innerWidth),
    vh: Math.max(1, window.innerHeight),
  }));

  useEffect(() => {
    const onResize = () => {
      setViewport({
        vw: Math.max(1, window.innerWidth),
        vh: Math.max(1, window.innerHeight),
      });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { vw, vh } = viewport;
  const viewAspect = vw / vh;
  const targetAspect = resolution.width / resolution.height;

  let w = vw;
  let h = vh;
  let x = 0;
  let y = 0;

  if (Math.abs(targetAspect - viewAspect) >= 0.005) {
    if (targetAspect < viewAspect) {
      h = vh;
      w = Math.round(vh * targetAspect);
      x = Math.round((vw - w) / 2);
      y = 0;
    } else {
      w = vw;
      h = Math.round(vw / targetAspect);
      x = 0;
      y = Math.round((vh - h) / 2);
    }
  }

  const label = `${resolution.width}×${resolution.height} · ${resolution.aspectLabel}`;
  const labelX = Math.max(16, x + w - 16);
  const labelY = Math.max(28, y + 26);
  const bx1 = x + 0.5;
  const by1 = y + 0.5;
  const bx2 = Math.max(bx1, x + w - 0.5);
  const by2 = Math.max(by1, y + h - 0.5);
  const gapForWordmark = x < 176 && y >= 14 && y <= 56;
  const topLineStart = gapForWordmark ? Math.min(bx2, 176) : bx1;

  return (
    <svg
      aria-hidden="true"
      className="fixed inset-0 z-[5] w-full h-full pointer-events-none select-none"
      viewBox={`0 0 ${vw} ${vh}`}
      preserveAspectRatio="none"
    >
      <defs>
        <mask id="block3d-frame-guide-mask">
          <rect x={0} y={0} width={vw} height={vh} fill="white" />
          <rect x={x} y={y} width={w} height={h} fill="black" />
        </mask>
      </defs>

      <rect
        x={0}
        y={0}
        width={vw}
        height={vh}
        fill="rgba(7, 9, 13, 0.52)"
        mask="url(#block3d-frame-guide-mask)"
      />

      <g stroke="rgba(251, 191, 36, 0.58)" strokeWidth={1}>
        <line x1={topLineStart} y1={by1} x2={bx2} y2={by1} />
        <line x1={bx2} y1={by1} x2={bx2} y2={by2} />
        <line x1={bx2} y1={by2} x2={bx1} y2={by2} />
        <line x1={bx1} y1={by2} x2={bx1} y2={by1} />
      </g>

      <text
        x={labelX}
        y={labelY}
        textAnchor="end"
        paintOrder="stroke"
        stroke="rgba(7, 9, 13, 0.85)"
        strokeWidth={3}
        strokeLinejoin="round"
        className="font-mono tabular-nums text-[11px] font-medium"
        fill="rgba(255, 255, 255, 0.94)"
      >
        {label}
      </text>
    </svg>
  );
}
