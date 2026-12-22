import React from 'react';
import { CATALOG_ITEMS, type AppMode, type BlockType } from '../types/stage';
import type { RemoteCursorHoverInfo } from '../stage/StageCanvas';

interface RemoteDisplayCursorOverlayProps {
  visible: boolean;
  nx: number;
  ny: number;
  clickSeq: number;
  clickButton: 'left' | 'right';
  controllerMode: AppMode;
  selectedBlockType: BlockType;
  eraserMode: boolean;
  selectMode: boolean;
  hoverInfo: RemoteCursorHoverInfo | null;
}

export const RemoteDisplayCursorOverlay: React.FC<RemoteDisplayCursorOverlayProps> = ({
  visible,
  nx,
  ny,
  clickSeq,
  clickButton,
  controllerMode,
  selectedBlockType,
  eraserMode,
  selectMode,
  hoverInfo,
}) => {
  if (!visible) return null;

  const pieceLabel =
    CATALOG_ITEMS.find((item) => item.type === selectedBlockType)?.shortLabel ?? selectedBlockType;

  const modeAccent = eraserMode ? '#f43f5e' : selectMode ? '#38bdf8' : '#22d3ee';

  const modeTag = eraserMode ? 'Erase' : selectMode ? 'Select' : pieceLabel;

  const coordText = hoverInfo?.coords
    ? `${hoverInfo.coords[0].toFixed(1)}, ${hoverInfo.coords[1].toFixed(1)}, ${hoverInfo.coords[2].toFixed(1)}`
    : null;

  const leftPct = `${Math.max(0, Math.min(1, nx)) * 100}%`;
  const topPct = `${Math.max(0, Math.min(1, ny)) * 100}%`;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      aria-hidden="true"
    >
      <div
        className="absolute will-change-transform transition-[left,top] duration-75 ease-out"
        style={{ left: leftPct, top: topPct }}
      >
        {/* Click ripple feedback */}
        {clickSeq > 0 && (
          <span
            key={clickSeq}
            className="absolute -left-4 -top-4 w-8 h-8 rounded-full border-2 animate-ping opacity-75"
            style={{
              borderColor: clickButton === 'right' ? '#f43f5e' : modeAccent,
              animationIterationCount: 1,
              animationDuration: '320ms',
            }}
          />
        )}

        {/* Precision CAD crosshair ring + PC pointer arrow */}
        <div className="relative -translate-x-1 -translate-y-1">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            className="drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]"
          >
            <circle
              cx="6"
              cy="6"
              r="5"
              stroke={modeAccent}
              strokeWidth="1.25"
              strokeOpacity="0.65"
            />
            <path
              d="M5 4L19 11.5L12.6 13.6L10.4 20L5 4Z"
              fill="#ffffff"
              stroke="#020617"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>

          {/* Subtle single-line cursor telemetry */}
          <div className="absolute left-6 top-4 flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-950/85 border border-white/15 backdrop-blur-xs shadow-lg whitespace-nowrap">
            <span
              className="text-[10px] font-display font-bold tracking-wide"
              style={{ color: modeAccent }}
            >
              {modeTag}
            </span>
            {coordText && (
              <span className="text-[10px] font-mono-tabular text-slate-300">
                ({coordText})
              </span>
            )}
            {hoverInfo?.snapLocked && !eraserMode && !selectMode && (
              <span className="text-[9px] font-mono-tabular font-bold text-emerald-300">
                SNAP
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
