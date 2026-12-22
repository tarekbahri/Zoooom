import React from 'react';
import { ChevronRight, Eye, Pause, Play, X } from 'lucide-react';

interface ClientPreviewOverlayProps {
  projectName: string;
  djBrandText: string;
  activeCueName: string | null;
  cinemaOrbit: boolean;
  onToggleCinemaOrbit: () => void;
  onGoNextCue: () => void;
  onExit: () => void;
}

export const ClientPreviewOverlay: React.FC<ClientPreviewOverlayProps> = ({
  projectName,
  djBrandText,
  activeCueName,
  cinemaOrbit,
  onToggleCinemaOrbit,
  onGoNextCue,
  onExit,
}) => {
  return (
    <div
      role="region"
      aria-label="Client Preview Presentation Controls"
      data-testid="client-preview-overlay"
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-24px)] rounded-2xl bg-[#070b14]/82 hover:bg-[#070b14]/95 backdrop-blur-md border border-cyan-400/35 shadow-[0_14px_48px_rgba(0,0,0,0.65)] px-3 py-2 flex items-center gap-2.5 text-slate-100 transition-opacity opacity-90 hover:opacity-100"
    >
      <div className="flex items-center gap-2 min-w-0 pr-2 border-r border-white/15">
        <span className="w-6 h-6 rounded-lg bg-cyan-500/20 border border-cyan-400/40 flex items-center justify-center shrink-0">
          <Eye className="w-3.5 h-3.5 text-cyan-300" />
        </span>
        <div className="min-w-0">
          <div className="font-display text-xs font-bold tracking-wider text-white truncate max-w-[160px] sm:max-w-[220px]">
            {projectName || 'CDBPRO Mainstage'}
          </div>
          <div className="text-[10px] text-cyan-200/80 truncate">
            {djBrandText || 'CDBPRO'}
            {activeCueName ? ` · ${activeCueName}` : ''}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleCinemaOrbit}
        aria-pressed={cinemaOrbit}
        aria-label={cinemaOrbit ? 'Pause camera tour' : 'Play camera tour'}
        className={`h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
          cinemaOrbit
            ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100'
            : 'bg-slate-800/90 border-white/15 text-slate-200 hover:bg-slate-700'
        }`}
      >
        {cinemaOrbit ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        <span className="hidden sm:inline">{cinemaOrbit ? 'Tour ON' : 'Tour PAUSED'}</span>
      </button>

      <button
        type="button"
        onClick={onGoNextCue}
        aria-label="Next Cue"
        title="Next Cue (Spacebar)"
        className="h-8 px-2.5 rounded-lg bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-xs font-display font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
      >
        <span>NEXT</span>
        <ChevronRight className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        data-testid="exit-client-preview-btn"
        onClick={onExit}
        aria-label="Exit Client Preview"
        title="Exit Client Preview (Esc)"
        className="h-8 px-2.5 rounded-lg bg-white/10 hover:bg-rose-500/30 border border-white/15 text-slate-100 hover:text-rose-200 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
      >
        <X className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Exit</span>
      </button>
    </div>
  );
};
