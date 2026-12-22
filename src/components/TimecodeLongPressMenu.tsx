import React, { useEffect } from 'react';
import { Clock, Copy, CopyPlus, Scissors, SlidersHorizontal, Trash2, X } from 'lucide-react';
import type { AppLanguage } from '../i18n/translations';
import { computeOverlayAnchorPosition } from '../stage/timecodePalette';
import { formatCueDurationCompact, type TimelineCue } from '../utils/timecodeEngine';

interface TimecodeLongPressMenuProps {
  cue: TimelineCue;
  anchorRect: { left: number; top: number; width: number; height: number };
  language: AppLanguage;
  canSplit: boolean;
  isLocked: boolean;
  onOpenDuration: (cue: TimelineCue) => void;
  onOpenInspector: (cue: TimelineCue) => void;
  onCopy: (cue: TimelineCue) => void;
  onDuplicate: (cue: TimelineCue) => void;
  onSplit: (cue: TimelineCue) => void;
  onDelete: (cue: TimelineCue) => void;
  onClose: () => void;
}

export const TimecodeLongPressMenu: React.FC<TimecodeLongPressMenuProps> = ({
  cue,
  anchorRect,
  language,
  canSplit,
  isLocked,
  onOpenDuration,
  onOpenInspector,
  onCopy,
  onDuplicate,
  onSplit,
  onDelete,
  onClose,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const menuW = 246;
  const menuH = 166;
  const pos = computeOverlayAnchorPosition(anchorRect, vw, vh, menuW, menuH, 10);
  const dur = cue.durationSec ?? 2.5;
  const durLabel = formatCueDurationCompact(dur);
  const endLabel = (cue.timeSec + dur).toFixed(2);

  return (
    <div
      className="fixed inset-0 z-[120] touch-none tc-no-callout"
      onPointerDown={(e) => {
        e.stopPropagation();
        onClose();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div
        role="menu"
        data-testid="tc-longpress-menu"
        aria-label={`Quick actions for ${cue.label}`}
        style={{ left: `${pos.left}px`, top: `${pos.top}px`, width: `${menuW}px` }}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        className="fixed rounded-xl bg-[#141822] border border-cyan-400/55 shadow-[0_18px_48px_rgba(0,0,0,0.8)] p-2 text-slate-100 tc-no-callout"
      >
        <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#252c3b]">
          <div className="min-w-0">
            <div className="text-[10.5px] font-bold text-slate-100 truncate leading-tight">
              {cue.label}
            </div>
            <div className="text-[9px] font-mono-tabular text-cyan-300/90 leading-tight">
              {cue.timeSec.toFixed(2)}s → {endLabel}s · {durLabel}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss quick actions"
            className="w-6 h-6 rounded hover:bg-[#232938] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          <button
            type="button"
            role="menuitem"
            data-testid="tc-longpress-duration-btn"
            onClick={() => {
              onOpenDuration(cue);
              onClose();
            }}
            className="min-h-[48px] px-1.5 py-1.5 rounded-lg bg-[#1b2232] hover:bg-amber-500/20 border border-[#2d364a] hover:border-amber-400/70 text-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Clock className="w-4 h-4 text-amber-400" />
            <span className="text-[9.5px] font-bold whitespace-nowrap">
              {language === 'ar' ? 'المدة / دخول' : 'In/Out/Dur'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="tc-longpress-edit-btn"
            onClick={() => {
              onOpenInspector(cue);
              onClose();
            }}
            className="min-h-[48px] px-1.5 py-1.5 rounded-lg bg-[#1b2232] hover:bg-cyan-500/20 border border-[#2d364a] hover:border-cyan-400/70 text-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <SlidersHorizontal className="w-4 h-4 text-cyan-400" />
            <span className="text-[9.5px] font-bold whitespace-nowrap">
              {language === 'ar' ? 'تعديل FX' : 'Edit FX'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="tc-longpress-copy-btn"
            onClick={() => {
              onCopy(cue);
              onClose();
            }}
            className="min-h-[48px] px-1.5 py-1.5 rounded-lg bg-[#1b2232] hover:bg-sky-500/20 border border-[#2d364a] hover:border-sky-400/70 text-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Copy className="w-4 h-4 text-sky-400" />
            <span className="text-[9.5px] font-bold whitespace-nowrap">
              {language === 'ar' ? 'نسخ' : language === 'fr' ? 'Copier' : 'Copy'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="tc-longpress-dup-btn"
            onClick={() => {
              onDuplicate(cue);
              onClose();
            }}
            className="min-h-[48px] px-1.5 py-1.5 rounded-lg bg-[#1b2232] hover:bg-emerald-500/20 border border-[#2d364a] hover:border-emerald-400/70 text-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <CopyPlus className="w-4 h-4 text-emerald-400" />
            <span className="text-[9.5px] font-bold whitespace-nowrap">
              {language === 'ar' ? 'مضاعفة' : language === 'fr' ? 'Dupliquer' : 'Dup'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="tc-longpress-split-btn"
            disabled={!canSplit || isLocked}
            onClick={() => {
              onSplit(cue);
              onClose();
            }}
            className="min-h-[48px] px-1.5 py-1.5 rounded-lg bg-[#1b2232] hover:bg-violet-500/20 border border-[#2d364a] hover:border-violet-400/70 disabled:opacity-35 disabled:cursor-not-allowed text-slate-100 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Scissors className="w-4 h-4 text-violet-400" />
            <span className="text-[9.5px] font-bold whitespace-nowrap">
              {language === 'ar' ? 'قص' : 'Crop / Split'}
            </span>
          </button>

          <button
            type="button"
            role="menuitem"
            data-testid="tc-longpress-delete-btn"
            disabled={isLocked}
            onClick={() => {
              onDelete(cue);
              onClose();
            }}
            className="min-h-[48px] px-1.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-900/70 border border-rose-500/40 disabled:opacity-35 disabled:cursor-not-allowed text-rose-200 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
          >
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span className="text-[9.5px] font-bold whitespace-nowrap">
              {language === 'ar' ? 'حذف' : 'Delete'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
