import React, { useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Box,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Image as ImageIcon,
  Layers,
  Lock,
  Move3d,
  Trash2,
  Unlock,
  Upload,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  BUILDER_LAYERS,
  type BuilderLayerId,
  type LayerFlags,
} from '../utils/builderProTools';
import type { CustomGlbAsset } from '../stage/customAssets';

interface BuilderLayersPopoverProps {
  open: boolean;
  onToggleOpen: () => void;
  mirrorBuild: boolean;
  onToggleMirrorBuild: () => void;
  gizmoEnabled: boolean;
  onToggleGizmo: () => void;
  layerVisibility: LayerFlags;
  layerLocks: LayerFlags;
  layerCounts: Record<BuilderLayerId, number>;
  onToggleLayerVisible: (id: BuilderLayerId) => void;
  onToggleLayerLock: (id: BuilderLayerId) => void;
  onShowAllLayers: () => void;
  customGlbAssets: CustomGlbAsset[];
  activeGlbId: string | null;
  onImportGlb: (file: File) => void;
  onSelectGlbForPlace: (id: string) => void;
  customLogoName: string | null;
  onImportLogo: (file: File) => void;
  onClearLogo: () => void;
}

export const BuilderLayersPopover: React.FC<BuilderLayersPopoverProps> = ({
  open,
  onToggleOpen,
  mirrorBuild,
  onToggleMirrorBuild,
  gizmoEnabled,
  onToggleGizmo,
  layerVisibility,
  layerLocks,
  layerCounts,
  onToggleLayerVisible,
  onToggleLayerLock,
  onShowAllLayers,
  customGlbAssets,
  activeGlbId,
  onImportGlb,
  onSelectGlbForPlace,
  customLogoName,
  onImportLogo,
  onClearLogo,
}) => {
  const { language } = useI18n();
  const isAr = language === 'ar';
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const hiddenCount = BUILDER_LAYERS.filter((l) => !layerVisibility[l.id]).length;
  const lockedCount = BUILDER_LAYERS.filter((l) => layerLocks[l.id]).length;

  return (
    <div className="relative shrink-0">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={open}
        aria-label="Builder Layers & 3D Imports"
        title="Layers (Show/Hide/Lock), Mirror Build, 3D Gizmo & GLB/Logo Import"
        className={`w-full flex items-center justify-between gap-1.5 px-2.5 h-8 rounded-lg border text-[11.5px] font-medium cursor-pointer whitespace-nowrap transition-colors ${
          open || hiddenCount > 0 || lockedCount > 0
            ? 'bg-violet-50 border-violet-300 text-violet-900 font-semibold'
            : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          <Layers className="w-3.5 h-3.5 text-violet-600 shrink-0" />
          <span className="truncate">{isAr ? 'الطبقات و 3D' : 'Layers & 3D Import'}</span>
        </span>
        {(hiddenCount > 0 || lockedCount > 0) && (
          <span className="font-mono-tabular text-[10px] px-1.5 py-0.5 rounded bg-violet-200 text-violet-900 font-bold">
            {hiddenCount + lockedCount}
          </span>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              onClick={onToggleOpen}
              className="fixed inset-0 z-40"
            />
            <div
              role="dialog"
              aria-label="Layers and Pro Build Tools"
              className="fixed left-13 right-2 sm:left-14 sm:right-auto top-[88px] z-50 sm:w-[320px] max-h-[76dvh] overflow-y-auto console-scroll rounded-xl bg-white text-slate-900 border border-slate-200 shadow-[0_18px_46px_rgba(15,23,42,0.24)] p-3 flex flex-col gap-3 pointer-events-auto"
            >
          {/* Pro Build Mode Toggles */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={onToggleMirrorBuild}
              aria-pressed={mirrorBuild}
              className={`px-2 py-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                mirrorBuild
                  ? 'bg-sky-50 border-sky-400 text-sky-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0 text-sky-600" />
              <span>{isAr ? 'تناظر L↔R' : 'Mirror L↔R'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleGizmo}
              aria-pressed={gizmoEnabled}
              className={`px-2 py-2 rounded-lg border text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                gizmoEnabled
                  ? 'bg-amber-50 border-amber-400 text-amber-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title="Enable 3D drag arrows on a selected fixture"
            >
              <Move3d className="w-3.5 h-3.5 shrink-0 text-amber-600" />
              <span>{isAr ? 'أسهم 3D' : '3D Gizmo'}</span>
            </button>
          </div>

          {/* Layer Visibility & Lock List */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-slate-500">
              <span>{isAr ? 'طبقات المسرح (Layers)' : 'Stage Layers'}</span>
              {(hiddenCount > 0 || lockedCount > 0) && (
                <button
                  type="button"
                  onClick={onShowAllLayers}
                  className="text-sky-600 hover:text-sky-700 cursor-pointer normal-case font-semibold"
                >
                  {isAr ? 'إظهار الكل' : 'Reset all'}
                </button>
              )}
            </div>
            <div className="flex flex-col gap-1 mt-0.5">
              {BUILDER_LAYERS.map((layer) => {
                const visible = layerVisibility[layer.id];
                const locked = layerLocks[layer.id];
                const count = layerCounts[layer.id] ?? 0;
                const label =
                  language === 'ar'
                    ? layer.labelAr
                    : language === 'fr'
                      ? layer.labelFr
                      : language === 'de'
                        ? layer.labelDe
                        : layer.label;
                return (
                  <div
                    key={layer.id}
                    className={`flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border text-xs ${
                      visible
                        ? 'bg-slate-50 border-slate-200 text-slate-800'
                        : 'bg-slate-100/70 border-slate-200/70 text-slate-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: layer.dotColor, opacity: visible ? 1 : 0.35 }}
                      />
                      <span className="truncate font-medium">{label}</span>
                      <span className="font-mono-tabular text-[10px] text-slate-400 shrink-0">
                        {count}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleLayerVisible(layer.id)}
                        aria-label={`${visible ? 'Hide' : 'Show'} ${layer.label}`}
                        aria-pressed={!visible}
                        className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer ${
                          visible
                            ? 'text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                            : 'bg-rose-100 text-rose-600'
                        }`}
                      >
                        {visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleLayerLock(layer.id)}
                        aria-label={`${locked ? 'Unlock' : 'Lock'} ${layer.label}`}
                        aria-pressed={locked}
                        className={`w-6 h-6 rounded flex items-center justify-center cursor-pointer ${
                          locked
                            ? 'bg-amber-100 text-amber-700'
                            : 'text-slate-500 hover:bg-slate-200 hover:text-slate-900'
                        }`}
                      >
                        {locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom 3D GLB/GLTF Importer */}
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Box className="w-3 h-3 text-pink-600" />
              <span>{isAr ? 'استيراد مجسّم 3D (.GLB/.GLTF)' : 'Import 3D Model (.GLB/.GLTF)'}</span>
            </div>
            <input
              ref={glbInputRef}
              type="file"
              accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onImportGlb(file);
              }}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => glbInputRef.current?.click()}
              className="w-full h-8 rounded-lg bg-pink-50 hover:bg-pink-100 border border-pink-200 text-pink-800 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isAr ? 'رفع ملف GLB / GLTF' : 'Upload .GLB / .GLTF Prop'}</span>
            </button>
            {customGlbAssets.length > 0 && (
              <div className="flex flex-col gap-1 max-h-24 overflow-y-auto console-scroll">
                {customGlbAssets.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onSelectGlbForPlace(a.id)}
                    className={`px-2 py-1 rounded text-[11px] text-left border flex items-center justify-between cursor-pointer ${
                      activeGlbId === a.id
                        ? 'bg-pink-50 border-pink-400 text-pink-900 font-semibold'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{a.name}</span>
                    <span className="font-mono-tabular text-[9.5px] text-slate-500 shrink-0 ms-1" dir="ltr">
                      {a.dims.w}×{a.dims.h}m
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Transparent Artist PNG Logo Importer */}
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-1.5">
            <div className="text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <ImageIcon className="w-3 h-3 text-sky-600" />
              <span>{isAr ? 'لوغو الفنان الشفاف (.PNG)' : 'Artist Stage Logo (.PNG / .SVG)'}</span>
            </div>
            <input
              ref={logoInputRef}
              type="file"
              accept=".png,.webp,.svg,image/png,image/webp,image/svg+xml"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) onImportLogo(file);
              }}
              className="hidden"
            />
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="flex-1 h-8 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-900 text-[11px] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span className="truncate">
                  {customLogoName
                    ? customLogoName
                    : isAr ? 'رفع لوغو شفاف' : 'Upload Transparent Logo'}
                </span>
              </button>
              {customLogoName && (
                <button
                  type="button"
                  onClick={onClearLogo}
                  aria-label="Remove custom artist logo"
                  className="h-8 w-8 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
          </div>
          </>,
          document.body
        )}
    </div>
  );
};
