import { useEffect, useState } from 'react';
import { Check, Copy, Download, FileText, X } from 'lucide-react';
import {
  formatTimecode,
  generateScriptText,
  generateSrt,
  getProjectDuration,
  getShotStartTimes,
} from '../projects/story';
import type { StoryProject } from '../types/story';

interface ScriptModalProps {
  project: StoryProject;
  currentShotIndex: number;
  onJumpToShot: (shotIndex: number) => void;
  onClose: () => void;
}

function downloadText(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ScriptModal({
  project,
  currentShotIndex,
  onJumpToShot,
  onClose,
}: ScriptModalProps) {
  const [copied, setCopied] = useState(false);
  const starts = getShotStartTimes(project);
  const total = getProjectDuration(project);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generateScriptText(project));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be unavailable in restricted frames
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="story-script-title"
      onClick={onClose}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4 sm:p-6 select-text"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[min(780px,96vw)] max-h-[82vh] flex flex-col bg-[#0e1116] border border-white/12 rounded-xl shadow-2xl overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-white/10">
          <div className="min-w-0">
            <h2 id="story-script-title" className="font-display text-lg font-semibold text-white truncate">
              {project.title}
            </h2>
            <p className="text-xs text-neutral-400 font-mono tabular-nums mt-0.5">
              {project.shots.length} shots · {formatTimecode(total)} · Narrator monologue only
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-200 bg-white/[0.07] hover:bg-white/[0.14] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-amber-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
            <button
              type="button"
              onClick={() => downloadText(generateSrt(project), `${project.slug}.srt`, 'text/plain;charset=utf-8')}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-neutral-200 bg-white/[0.07] hover:bg-white/[0.14] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>SRT</span>
            </button>
            <button
              type="button"
              onClick={() =>
                downloadText(generateScriptText(project), `${project.slug}-naskah.txt`, 'text/plain;charset=utf-8')
              }
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#0c0e12] bg-amber-500 hover:bg-amber-400 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Download TXT</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close script"
              className="p-1.5 text-neutral-400 hover:text-white hover:bg-white/[0.08] rounded-md transition-colors cursor-pointer ml-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto studio-scroll px-5 py-4 space-y-5">
          <p className="text-sm leading-relaxed text-neutral-300 border-b border-white/10 pb-4">
            {project.premise}
          </p>

          <ol className="divide-y divide-white/[0.07]">
            {project.shots.map((shot, idx) => {
              const start = starts[idx];
              const end = start + shot.duration;
              const isCurrent = idx === currentShotIndex;
              return (
                <li key={shot.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        onJumpToShot(idx);
                        onClose();
                      }}
                      className={`text-left text-sm font-semibold transition-colors cursor-pointer hover:text-amber-300 ${
                        isCurrent ? 'text-amber-400' : 'text-white'
                      }`}
                    >
                      {String(shot.index).padStart(2, '0')}. {shot.shortTitle}
                      <span className="ml-2 text-xs font-normal text-neutral-400">{shot.locationLabel}</span>
                    </button>
                    <span className="font-mono tabular-nums text-[11px] text-neutral-400 whitespace-nowrap shrink-0">
                      {formatTimecode(start)} – {formatTimecode(end)}
                    </span>
                  </div>

                  <p className="text-xs text-neutral-400 mt-1 leading-relaxed">{shot.visualNote}</p>

                  <div className="mt-2 space-y-1 pl-3 border-l-2 border-amber-500/40">
                    {shot.narration.map((cue) => (
                      <p key={cue.id} className="text-[13px] leading-relaxed text-neutral-100">
                        “{cue.text}”
                      </p>
                    ))}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </div>
  );
}
