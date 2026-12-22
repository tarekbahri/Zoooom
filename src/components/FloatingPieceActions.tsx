import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Layers,
  Sliders,
  X,
} from 'lucide-react';
import { CATALOG_ITEMS, type VoxelBlock } from '../types/stage';
import {
  clampRepeatCount,
  computeFloatingPopoverLayout,
  getDefaultRepeatDirection,
  type FloatingPopoverPlacement,
  type RepeatDirection,
} from '../stage/builderArrayTools';
import { isRfxConfigurableType } from '../stage/fxSetupHelpers';

interface FloatingPieceActionsProps {
  anchorContainerRef: React.RefObject<HTMLDivElement | null>;
  anchorBlock: VoxelBlock | null;
  rfxWindowOpen: boolean;
  onToggleRfx: () => void;
  onApplyArrayRepeat: (sourceId: string, direction: RepeatDirection, count: number) => void;
  onDismissAnchor: () => void;
}

const DIRECTION_OPTIONS: Array<{
  id: RepeatDirection;
  label: string;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'up', label: 'Up', title: 'Stack Up (+Y)', icon: ArrowUp },
  { id: 'down', label: 'Down', title: 'Stack Down (-Y)', icon: ArrowDown },
  { id: 'left', label: 'Left', title: 'Repeat Left (-X)', icon: ArrowLeft },
  { id: 'right', label: 'Right', title: 'Repeat Right (+X)', icon: ArrowRight },
  { id: 'forward', label: 'Fwd', title: 'Repeat Forward (-Z)', icon: ArrowUp },
  { id: 'back', label: 'Back', title: 'Repeat Back (+Z)', icon: ArrowDown },
];

const QUICK_COUNTS = [2, 4, 6, 9, 10] as const;

export const FloatingPieceActions: React.FC<FloatingPieceActionsProps> = ({
  anchorContainerRef,
  anchorBlock,
  rfxWindowOpen,
  onToggleRfx,
  onApplyArrayRepeat,
  onDismissAnchor,
}) => {
  const [arrayOpen, setArrayOpen] = useState(false);
  const [direction, setDirection] = useState<RepeatDirection>('up');
  const [count, setCount] = useState<number>(9);
  const [popoverLayout, setPopoverLayout] = useState<FloatingPopoverPlacement>({
    placement: 'top',
    shiftX: 0,
  });
  const barRef = useRef<HTMLDivElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!anchorBlock) {
      setArrayOpen(false);
      return;
    }
    const defDir = getDefaultRepeatDirection(anchorBlock.type);
    setDirection(defDir);
    setCount(defDir === 'up' ? 9 : 4);
  }, [anchorBlock?.id, anchorBlock?.type]);

  useLayoutEffect(() => {
    if (!arrayOpen) return;
    const barEl = barRef.current;
    const popEl = popoverRef.current;
    if (!barEl || !popEl) return;
    const barRect = barEl.getBoundingClientRect();
    const popRect = popEl.getBoundingClientRect();
    const next = computeFloatingPopoverLayout({
      barLeft: barRect.left,
      barTop: barRect.top,
      barBottom: barRect.bottom,
      popoverWidth: popRect.width || 252,
      popoverHeight: popRect.height || 235,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      margin: 12,
      gap: 6,
    });
    setPopoverLayout((prev) =>
      prev.placement === next.placement && prev.shiftX === next.shiftX ? prev : next
    );
  }, [arrayOpen, anchorBlock?.id, count, direction]);

  const pieceLabel = useMemo(() => {
    if (!anchorBlock) return '';
    return (
      CATALOG_ITEMS.find((item) => item.type === anchorBlock.type)?.shortLabel ?? anchorBlock.type
    );
  }, [anchorBlock]);

  const showRfxBtn = anchorBlock ? isRfxConfigurableType(anchorBlock.type) : false;

  const handleApply = () => {
    if (!anchorBlock) return;
    onApplyArrayRepeat(anchorBlock.id, direction, clampRepeatCount(count));
    setArrayOpen(false);
  };

  return (
    <div
      ref={anchorContainerRef}
      style={{ display: 'none' }}
      className="pointer-events-none absolute top-0 left-0 z-30 flex-col items-start will-change-transform"
    >
      {anchorBlock && (
        <div className="relative flex flex-col items-start">
          {arrayOpen && (
            <div
              ref={popoverRef}
              data-testid="floating-array-popover"
              data-placement={popoverLayout.placement}
              role="dialog"
              aria-label="Quick Stack and Repeat Array"
              style={{
                transform: popoverLayout.shiftX
                  ? `translateX(${popoverLayout.shiftX}px)`
                  : undefined,
              }}
              className={`pointer-events-auto absolute left-0 ${
                popoverLayout.placement === 'top' ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
              } w-[min(calc(100vw-24px),252px)] rounded-xl bg-white/98 border border-slate-200 shadow-[0_18px_42px_rgba(15,23,42,0.28)] p-2.5 flex flex-col gap-2 text-slate-900`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-display font-bold text-slate-900 truncate">
                  Stack / Repeat {pieceLabel}
                </span>
                <span className="text-[10px] font-mono-tabular font-semibold text-sky-700 whitespace-nowrap">
                  Total {count + 1}
                </span>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Direction
                </span>
                <div className="grid grid-cols-3 gap-1">
                  {DIRECTION_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = direction === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setDirection(opt.id)}
                        title={opt.title}
                        className={`h-7 px-1.5 rounded-lg border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                          active
                            ? 'bg-sky-600 border-sky-700 text-white'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        <Icon className="w-3 h-3 shrink-0" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <span className="text-[9.5px] font-semibold uppercase tracking-wider text-slate-400">
                  Copies to Add
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {QUICK_COUNTS.map((preset) => {
                    const active = count === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCount(preset)}
                        className={`h-7 px-2 rounded-lg border text-[10.5px] font-mono-tabular font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-violet-600 border-violet-700 text-white'
                            : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                        }`}
                      >
                        +{preset}
                      </button>
                    );
                  })}
                  <input
                    type="number"
                    min={1}
                    max={24}
                    value={count}
                    onChange={(e) => setCount(clampRepeatCount(Number(e.target.value)))}
                    aria-label="Custom repeat count"
                    className="w-14 h-7 px-1.5 rounded-lg bg-slate-50 border border-slate-200 focus:border-sky-500 text-[11px] font-mono-tabular font-bold text-slate-900 text-center outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                data-testid="floating-array-apply-btn"
                onClick={handleApply}
                className="w-full h-8 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-display text-xs font-bold cursor-pointer transition-colors shadow-sm"
              >
                Add {count} (Total {count + 1})
              </button>
            </div>
          )}
          <div
            ref={barRef}
            data-testid="floating-piece-bar"
            className="pointer-events-auto flex items-center gap-1 p-1 rounded-xl bg-white/95 border border-slate-200/90 shadow-[0_12px_30px_rgba(15,23,42,0.24)] text-slate-900 backdrop-blur-sm"
          >
            <span className="px-1.5 text-[10.5px] font-display font-bold text-slate-700 max-w-[96px] truncate">
              {pieceLabel}
            </span>

            {showRfxBtn && (
              <button
                type="button"
                data-testid="floating-rfx-btn"
                onClick={() => {
                  setArrayOpen(false);
                  onToggleRfx();
                }}
                aria-pressed={rfxWindowOpen}
                title="Open FX & Lighting Controls for this component (RFX)"
                className={`h-7 px-2 rounded-lg border text-[11px] font-display font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                  rfxWindowOpen
                    ? 'bg-violet-600 border-violet-700 text-white shadow-sm'
                    : 'bg-violet-50 hover:bg-violet-100 border-violet-300 text-violet-900'
                }`}
              >
                <Sliders className="w-3 h-3 shrink-0" />
                <span>RFX</span>
              </button>
            )}

            <button
              type="button"
              data-testid="floating-array-btn"
              onClick={() => setArrayOpen((v) => !v)}
              aria-expanded={arrayOpen}
              aria-label="Quick Stack or Repeat Array (+*|)"
              title="One-Click Stack & Array Repeat (+*|)"
              className={`h-7 px-2 rounded-lg border text-[11px] font-mono-tabular font-bold flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap ${
                arrayOpen
                  ? 'bg-sky-600 border-sky-700 text-white shadow-sm'
                  : 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-sky-900'
              }`}
            >
              <Layers className="w-3 h-3 shrink-0" />
              <span>+*|</span>
            </button>

            <button
              type="button"
              data-testid="floating-anchor-dismiss"
              onClick={() => {
                setArrayOpen(false);
                onDismissAnchor();
              }}
              aria-label="Hide floating piece bar"
              title="Hide bar"
              className="w-6 h-7 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
