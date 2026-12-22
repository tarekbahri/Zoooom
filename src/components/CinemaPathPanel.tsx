import React from 'react';
import { Play, Plus, RotateCcw, Square, Trash2, X } from 'lucide-react';
import {
  CINEMA_MAX_DURATION_SEC,
  CINEMA_MAX_KEYFRAMES,
  CINEMA_MAX_SPEED,
  CINEMA_MIN_DURATION_SEC,
  CINEMA_MIN_KEYFRAMES,
  CINEMA_MIN_SPEED,
  CINEMA_WAYPOINT_PRESETS,
  addCinemaKeyframe,
  createDefaultCinemaPath,
  normalizeCinemaPath,
  removeCinemaKeyframe,
  updateCinemaKeyframe,
  type CinemaPathConfig,
  type CinemaWaypointPreset,
} from '../stage/cinemaPath';

interface CinemaPathPanelProps {
  isOpen: boolean;
  cinemaPath: CinemaPathConfig | undefined;
  cinemaOrbit: boolean;
  onChangePath: (nextPath: CinemaPathConfig) => void;
  onLaunchFlight: () => void;
  onStopFlight: () => void;
  onClose: () => void;
}

export const CinemaPathPanel: React.FC<CinemaPathPanelProps> = ({
  isOpen,
  cinemaPath,
  cinemaOrbit,
  onChangePath,
  onLaunchFlight,
  onStopFlight,
  onClose,
}) => {
  if (!isOpen) return null;

  const path = normalizeCinemaPath(cinemaPath);
  const canAdd = path.keyframes.length < CINEMA_MAX_KEYFRAMES;
  const canRemove = path.keyframes.length > CINEMA_MIN_KEYFRAMES;

  const totalSec =
    path.keyframes.reduce((sum, kf) => sum + kf.durationSec, 0) +
    (path.loopOrbit360 ? 8 : 0);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-900/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Cinema Camera Path Setup"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 text-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88dvh]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <span aria-hidden="true" className="text-base">
              🎥
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold tracking-wider text-slate-900 uppercase truncate">
                Cam Path Setup
              </h2>
              <p className="text-[11px] text-slate-600 truncate">
                Pre-show camera flight ({path.keyframes.length} steps · {totalSec}s loop)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Cam Path Setup"
            className="p-1.5 rounded-lg bg-white hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Keyframes List */}
        <div className="p-3.5 overflow-y-auto console-scroll flex flex-col gap-2.5 bg-white">
          {path.keyframes.map((kf, idx) => (
            <div
              key={kf.id}
              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <span className="px-2 py-0.5 rounded bg-sky-100 border border-sky-200 font-mono-tabular text-[10.5px] font-bold text-sky-700 shrink-0">
                    Step {idx + 1}
                  </span>
                  <select
                    aria-label={`Step ${idx + 1} camera waypoint`}
                    value={kf.preset}
                    onChange={(e) =>
                      onChangePath(
                        updateCinemaKeyframe(path, kf.id, {
                          preset: e.target.value as CinemaWaypointPreset,
                        })
                      )
                    }
                    className="flex-1 min-w-0 h-8 px-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 outline-none focus:border-sky-500 cursor-pointer"
                  >
                    {CINEMA_WAYPOINT_PRESETS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {canRemove && (
                  <button
                    type="button"
                    onClick={() => onChangePath(removeCinemaKeyframe(path, kf.id))}
                    aria-label={`Remove step ${idx + 1}`}
                    title="Remove step"
                    className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>Duration</span>
                    <span className="font-mono-tabular font-bold text-sky-700">
                      {kf.durationSec}s
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={`Step ${idx + 1} duration`}
                    min={CINEMA_MIN_DURATION_SEC}
                    max={CINEMA_MAX_DURATION_SEC}
                    step={0.5}
                    value={kf.durationSec}
                    onChange={(e) =>
                      onChangePath(
                        updateCinemaKeyframe(path, kf.id, {
                          durationSec: parseFloat(e.target.value),
                        })
                      )
                    }
                    className="w-full accent-sky-600 cursor-pointer"
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-600">
                    <span>Transition Speed</span>
                    <span className="font-mono-tabular font-bold text-amber-700">
                      {kf.transitionSpeed.toFixed(1)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    aria-label={`Step ${idx + 1} transition speed`}
                    min={CINEMA_MIN_SPEED}
                    max={CINEMA_MAX_SPEED}
                    step={0.1}
                    value={kf.transitionSpeed}
                    onChange={(e) =>
                      onChangePath(
                        updateCinemaKeyframe(path, kf.id, {
                          transitionSpeed: parseFloat(e.target.value),
                        })
                      )
                    }
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          ))}

          {/* Add Step + 360° Orbit Loop Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => onChangePath(addCinemaKeyframe(path))}
              disabled={!canAdd}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-35 border border-slate-200 text-xs font-semibold text-slate-800 flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-sky-600" />
              <span>Add Keyframe ({path.keyframes.length}/{CINEMA_MAX_KEYFRAMES})</span>
            </button>

            <label className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={path.loopOrbit360}
                onChange={(e) =>
                  onChangePath({ ...path, loopOrbit360: e.target.checked })
                }
                className="accent-sky-600 cursor-pointer"
              />
              <span>End with 360° Orbit</span>
            </label>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onChangePath(createDefaultCinemaPath())}
            className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5 text-slate-600" />
            <span>Reset Path</span>
          </button>

          <div className="flex items-center gap-2">
            {cinemaOrbit && (
              <button
                type="button"
                onClick={onStopFlight}
                className="px-3 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-bold text-rose-700 flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Stop Flight</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLaunchFlight}
              className="px-4 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Launch Cinema Flight</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
