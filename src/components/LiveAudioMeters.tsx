import React, { useEffect, useRef } from 'react';
import type { AudioMetrics } from '../types/stage';

interface LiveAudioMetersProps {
  metricsRef: React.RefObject<AudioMetrics | null>;
  active: boolean;
  bpm?: number;
  compact?: boolean;
}

/**
 * Zero-re-render 60fps DOM-driven frequency band visualizer (Sub-Bass, Mid, High) + Beat LED.
 */
export const LiveAudioMeters: React.FC<LiveAudioMetersProps> = ({
  metricsRef,
  active,
  bpm = 0,
  compact = false,
}) => {
  const bassBarRef = useRef<HTMLDivElement | null>(null);
  const midBarRef = useRef<HTMLDivElement | null>(null);
  const highBarRef = useRef<HTMLDivElement | null>(null);
  const beatDotRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const m = metricsRef.current;
      const bass = active && m ? Math.min(1, Math.max(0, m.bass)) : 0;
      const mid = active && m ? Math.min(1, Math.max(0, m.mid)) : 0;
      const high = active && m ? Math.min(1, Math.max(0, m.high)) : 0;
      const pulse = active && m ? Math.min(1, Math.max(0, m.beatPulse)) : 0;

      if (bassBarRef.current) {
        bassBarRef.current.style.height = `${Math.max(8, Math.round(bass * 100))}%`;
      }
      if (midBarRef.current) {
        midBarRef.current.style.height = `${Math.max(8, Math.round(mid * 100))}%`;
      }
      if (highBarRef.current) {
        highBarRef.current.style.height = `${Math.max(8, Math.round(high * 100))}%`;
      }
      if (beatDotRef.current) {
        beatDotRef.current.style.opacity = active ? String(0.28 + pulse * 0.72) : '0.2';
        beatDotRef.current.style.transform = `scale(${1 + pulse * 0.35})`;
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [metricsRef, active]);

  return (
    <div
      data-testid="live-audio-meters"
      title="Real-time Frequency Analyzer: Sub-Bass / Mid / High"
      className={`flex items-center gap-1 rounded-md border px-1.5 shrink-0 ${
        active
          ? 'bg-slate-900 border-emerald-500/50 text-emerald-300'
          : 'bg-slate-900/90 border-slate-700 text-slate-400'
      } ${compact ? 'h-[22px]' : 'h-7'}`}
    >
      <span
        ref={beatDotRef}
        aria-hidden="true"
        className={`w-1.5 h-1.5 rounded-full shrink-0 transition-transform ${
          active ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]' : 'bg-slate-600'
        }`}
      />
      <div className="flex items-end gap-[2px] h-3.5 w-5" aria-hidden="true">
        <div className="w-1 h-full bg-slate-800 rounded-[1px] flex items-end overflow-hidden">
          <div ref={bassBarRef} className="w-full bg-rose-500 rounded-[1px]" style={{ height: '8%' }} />
        </div>
        <div className="w-1 h-full bg-slate-800 rounded-[1px] flex items-end overflow-hidden">
          <div ref={midBarRef} className="w-full bg-amber-400 rounded-[1px]" style={{ height: '8%' }} />
        </div>
        <div className="w-1 h-full bg-slate-800 rounded-[1px] flex items-end overflow-hidden">
          <div ref={highBarRef} className="w-full bg-cyan-400 rounded-[1px]" style={{ height: '8%' }} />
        </div>
      </div>
      {!compact && (
        <span className="font-mono-tabular text-[9px] font-bold tracking-tight">
          {bpm > 0 ? `${Math.round(bpm)}` : 'SUB/M/H'}
        </span>
      )}
    </div>
  );
};
