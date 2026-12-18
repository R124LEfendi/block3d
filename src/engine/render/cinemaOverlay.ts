import type { StorySample } from '../../types/story';

export interface CinemaOverlayOptions {
  burnSubtitles: boolean;
  letterbox: boolean;
  showClock?: boolean;
  showTitleCard?: boolean;
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];
  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

/**
 * Shared 2D compositor used by both in-browser offline video export (MP4/WebM)
 * and headless CLI frame capture so fades, letterbox, title cards, clock timestamp,
 * and burned-in English subtitles match pixel-for-pixel across export paths.
 */
export function drawCinemaOverlay2D(
  ctx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  sample: StorySample,
  opts: CinemaOverlayOptions,
): void {
  const isWide = width > height * 1.1;
  const isPortrait = height > width * 1.1;
  const barH = opts.letterbox && isWide ? Math.round(height * 0.075) : 0;

  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(sourceCanvas, 0, 0, width, height);

  // Subtle top vignette when opening title card is shown over bright sky
  const showTitle = opts.showTitleCard !== false && sample.titleCard && sample.titleCard.opacity > 0.005;
  if (showTitle && sample.titleCard!.placement === 'upper') {
    const a = sample.titleCard!.opacity;
    const grad = ctx.createLinearGradient(0, barH, 0, height * 0.56);
    grad.addColorStop(0, `rgba(6, 8, 12, ${(0.58 * a).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(6, 8, 12, ${(0.34 * a).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(6, 8, 12, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, barH, width, height * 0.56 - barH);
  }

  // Subtle bottom contrast scrim when burned-in narrator subtitle is visible
  const showSub = opts.burnSubtitles && sample.subtitle && sample.subtitle.opacity > 0.005;
  if (showSub) {
    const a = sample.subtitle!.opacity;
    const scrimTop = height - barH - Math.round(height * (isPortrait ? 0.28 : 0.26));
    const grad = ctx.createLinearGradient(0, scrimTop, 0, height - barH);
    grad.addColorStop(0, 'rgba(5, 6, 9, 0)');
    grad.addColorStop(0.5, `rgba(5, 6, 9, ${(0.48 * a).toFixed(3)})`);
    grad.addColorStop(1, `rgba(5, 6, 9, ${(0.78 * a).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, scrimTop, width, height - barH - scrimTop);
  }

  // Quiet top-right story clock stamp (unboxed, clean contrast stroke)
  if (opts.showClock !== false && sample.clockLabel && sample.fadeBlack < 0.92) {
    const clockSize = Math.max(14, Math.round(Math.min(width, height) * 0.024));
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - sample.fadeBlack * 1.15) * 0.92;
    ctx.font = `500 ${clockSize}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    const padX = Math.round(width * 0.036);
    const padY = barH + Math.round(height * 0.032);
    ctx.lineWidth = Math.max(2, Math.round(clockSize * 0.16));
    ctx.strokeStyle = 'rgba(5, 6, 9, 0.78)';
    ctx.lineJoin = 'round';
    ctx.strokeText(sample.clockLabel, width - padX, padY);
    ctx.fillStyle = 'rgba(248, 245, 238, 0.94)';
    ctx.fillText(sample.clockLabel, width - padX, padY);
    ctx.restore();
  }

  // Fade-to-black & pale flash transitions (closing center title card renders ABOVE black)
  if (sample.flashWhite > 0.004) {
    ctx.fillStyle = `rgba(255, 247, 232, ${sample.flashWhite.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }
  if (sample.fadeBlack > 0.004) {
    ctx.fillStyle = `rgba(5, 6, 8, ${sample.fadeBlack.toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  }

  // Opening / closing title card
  if (showTitle && sample.titleCard) {
    const tc = sample.titleCard;
    ctx.save();
    ctx.globalAlpha = tc.opacity;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const ref = Math.min(width, height);
    const titleSize = Math.round(ref * (isPortrait ? 0.068 : 0.068));
    const eyeSize = Math.max(12, Math.round(ref * 0.02));
    const subSize = Math.max(14, Math.round(ref * 0.025));
    const centerY =
      tc.placement === 'upper'
        ? barH + Math.round((height - barH * 2) * (isPortrait ? 0.24 : 0.22))
        : Math.round(height * 0.5);

    ctx.shadowColor = 'rgba(0, 0, 0, 0.78)';
    ctx.shadowBlur = Math.round(titleSize * 0.42);
    ctx.shadowOffsetY = Math.round(titleSize * 0.05);

    if (tc.eyebrow) {
      ctx.font = `500 ${eyeSize}px "JetBrains Mono", ui-monospace, monospace`;
      ctx.fillStyle = 'rgba(251, 191, 36, 0.94)';
      ctx.fillText(tc.eyebrow, width / 2, centerY - Math.round(titleSize * 0.92));
    }

    ctx.font = `700 ${titleSize}px "Outfit", ui-sans-serif, system-ui, sans-serif`;
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = Math.max(2, Math.round(titleSize * 0.06));
    ctx.strokeStyle = 'rgba(5, 6, 9, 0.45)';
    ctx.strokeText(tc.title, width / 2, centerY);
    ctx.fillText(tc.title, width / 2, centerY);

    if (tc.subtitle) {
      ctx.font = `400 ${subSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
      ctx.fillStyle = 'rgba(241, 240, 236, 0.9)';
      const subLines = wrapTextLines(ctx, tc.subtitle, width * 0.78);
      const subLH = Math.round(subSize * 1.38);
      const startY = centerY + Math.round(titleSize * 0.85);
      subLines.forEach((line, idx) => {
        ctx.fillText(line, width / 2, startY + idx * subLH);
      });
    }
    ctx.restore();
  }

  // Crisp wrapped narrator subtitle
  if (showSub && sample.subtitle) {
    const sub = sample.subtitle;
    ctx.save();
    ctx.globalAlpha = sub.opacity;
    const ref = Math.min(width, height);
    const fontSize = Math.max(16, Math.round(ref * (isPortrait ? 0.036 : 0.032)));
    const lineHeight = Math.round(fontSize * 1.38);
    ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';

    const maxWidth = width * (isPortrait ? 0.84 : 0.74);
    const lines = wrapTextLines(ctx, sub.text, maxWidth);
    const bottomMargin = barH + Math.round(height * (isPortrait ? 0.08 : 0.052));
    const totalBlockH = lines.length * lineHeight;

    ctx.lineWidth = Math.max(3, Math.round(fontSize * 0.14));
    ctx.strokeStyle = 'rgba(5, 6, 9, 0.86)';
    ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
    ctx.shadowBlur = Math.round(fontSize * 0.35);
    ctx.shadowOffsetY = 2;

    lines.forEach((line, i) => {
      const y = height - bottomMargin - totalBlockH + (i + 1) * lineHeight;
      ctx.strokeText(line, width / 2, y);
      ctx.fillStyle = '#f8f7f4';
      ctx.fillText(line, width / 2, y);
    });
    ctx.restore();
  }

  // Crisp opaque letterbox bars drawn last so edges are razor-clean
  if (barH > 0) {
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, width, barH);
    ctx.fillRect(0, height - barH, width, barH);
  }

  ctx.restore();
}
