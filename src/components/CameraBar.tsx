import React, { useEffect, useRef, useState } from 'react';
import { Camera, Check, Clapperboard, Eye, Route } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { CAMERA_PRESETS, type CameraPresetId } from '../types/stage';

interface CameraBarProps {
  activePreset: CameraPresetId;
  onSelectPreset: (id: CameraPresetId) => void;
  showCinemaOrbit?: boolean;
  cinemaOrbit?: boolean;
  onToggleCinemaOrbit?: () => void;
  onOpenCamPathSetup?: () => void;
  onEnterClientPreview?: () => void;
  embedded?: boolean;
  compactIcon?: boolean;
  menuPlacement?: 'side-right' | 'below-right' | 'below-left';
}

const PRESET_ORDER: CameraPresetId[] = [
  'front',
  'top',
  'dj',
  'rail',
  'crowd',
  'stage_left',
  'stage_right',
  'foh_wide',
  'low_hero',
  'aerial_corner',
];

export const CameraBar: React.FC<CameraBarProps> = ({
  activePreset,
  onSelectPreset,
  showCinemaOrbit = false,
  cinemaOrbit = false,
  onToggleCinemaOrbit,
  onOpenCamPathSetup,
  onEnterClientPreview,
  embedded = false,
  compactIcon = true,
  menuPlacement = 'side-right',
}) => {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const presetLabels: Record<CameraPresetId, string> = {
    front: t.camFront,
    top: t.camTop,
    dj: t.camStageView,
    rail: t.camFrontRail,
    crowd: t.camAngle,
    stage_left: t.camStageLeft,
    stage_right: t.camStageRight,
    foh_wide: t.camFohWide,
    low_hero: t.camLowHero,
    aerial_corner: t.camAerialCorner,
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setOpen(false);
    };
    const onPointerDown = (ev: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(ev.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  const activeLabel = cinemaOrbit
    ? t.camCinemaOrbit
    : presetLabels[activePreset] ?? CAMERA_PRESETS[activePreset]?.label ?? t.camStageView;

  const wrapperClass = embedded
    ? 'relative z-40 inline-flex items-center'
    : 'fixed top-[calc(env(safe-area-inset-top,0px)+8px)] left-[max(8px,env(safe-area-inset-left,0px))] z-40 inline-flex items-center';

  const menuPosClass =
    menuPlacement === 'side-right'
      ? 'left-full top-0 ml-2'
      : menuPlacement === 'below-left'
      ? 'left-0 top-full mt-1.5'
      : 'right-0 top-full mt-1.5';

  return (
    <div ref={rootRef} className={wrapperClass}>
      <button
        type="button"
        data-testid="stage-view-cam-btn"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label={`Stage View: ${activeLabel}`}
        title={`Stage View: ${activeLabel}`}
        className={`flex items-center justify-center rounded-xl border transition-all cursor-pointer shadow-[0_8px_24px_rgba(15,23,42,0.18)] ${
          compactIcon ? 'w-9 h-9' : 'h-9 px-2.5 gap-1.5'
        } ${
          open
            ? 'bg-white border-sky-400 text-sky-700 ring-2 ring-sky-500/25 shadow-[0_10px_28px_rgba(15,23,42,0.28)]'
            : cinemaOrbit
            ? 'bg-sky-600 border-sky-700 text-white'
            : 'bg-white/95 hover:bg-white border-slate-200 text-slate-800 hover:text-slate-950'
        }`}
      >
        <Camera className="w-4 h-4 shrink-0" />
        {!compactIcon && (
          <span className="max-w-[110px] truncate text-[11px] font-display font-bold">
            {activeLabel}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Stage Camera Angles"
          className={`absolute ${menuPosClass} w-[min(calc(100vw-60px),292px)] rounded-xl bg-white text-slate-900 border border-slate-200 shadow-[0_18px_46px_rgba(15,23,42,0.24),0_2px_8px_rgba(15,23,42,0.08)] p-2 flex flex-col gap-2 z-50`}
        >
          <div className="flex items-center justify-between px-1 pb-1 border-b border-slate-100">
            <span className="text-[11px] font-semibold text-slate-500">
              {t.camStageView} · {PRESET_ORDER.length}
            </span>
            <span className="text-[11px] font-semibold text-sky-700 truncate max-w-[140px]">
              {activeLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {PRESET_ORDER.map((id) => {
              const isActive = !cinemaOrbit && activePreset === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={isActive}
                  data-testid={`cam-preset-${id}`}
                  onClick={() => {
                    onSelectPreset(id);
                    setOpen(false);
                  }}
                  className={`flex items-center justify-between gap-1.5 px-2.5 py-2 rounded-lg border text-left text-[11.5px] transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-sky-50 border-sky-400 text-sky-900 font-semibold'
                      : 'bg-slate-50/70 border-slate-200/80 text-slate-700 hover:bg-slate-100 hover:text-slate-950 font-medium'
                  }`}
                >
                  <span className="truncate">{presetLabels[id] ?? CAMERA_PRESETS[id].label}</span>
                  {isActive && <Check className="w-3.5 h-3.5 text-sky-600 shrink-0" />}
                </button>
              );
            })}
          </div>

          {showCinemaOrbit && (onOpenCamPathSetup || onToggleCinemaOrbit) && (
            <div className="pt-1.5 border-t border-slate-100 flex items-center gap-1.5">
              {onOpenCamPathSetup && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setOpen(false);
                    onOpenCamPathSetup();
                  }}
                  className="flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-medium text-slate-800 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Route className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span className="truncate">{t.camPathSetup}</span>
                </button>
              )}

              {onToggleCinemaOrbit && (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={cinemaOrbit}
                  onClick={() => {
                    onToggleCinemaOrbit();
                    setOpen(false);
                  }}
                  className={`flex-1 flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
                    cinemaOrbit
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-slate-100 border-slate-200 text-slate-800 hover:bg-slate-200'
                  }`}
                >
                  <Clapperboard className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{t.camCinemaOrbit}</span>
                </button>
              )}
            </div>
          )}
          {onEnterClientPreview && (
            <button
              type="button"
              role="menuitem"
              data-testid="camerabar-client-preview-btn"
              onClick={() => {
                setOpen(false);
                onEnterClientPreview();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg bg-cyan-50 hover:bg-cyan-100 border border-cyan-200 text-[11px] font-bold text-cyan-800 cursor-pointer transition-colors"
            >
              <Eye className="w-3.5 h-3.5 text-cyan-600 shrink-0" />
              <span>Client Preview Mode</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
