import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Crosshair,
  Flame,
  FlipHorizontal,
  FlipVertical,
  GripHorizontal,
  Hash,
  Move,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Tv,
  Type,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { AppLanguage } from '../i18n/translations';
import { LED_MEDIA_FILE_ACCEPT, formatMediaFileSize } from '../utils/ledMediaHelpers';
import {
  CATALOG_ITEMS,
  FIREWORK_STYLE_OPTIONS,
  isAnyLedWallType,
  isProLaserType,
  type BlockType,
  type ConsoleState,
  type FireworkStyleId,
  type FixtureCalibration,
  type LaserPattern,
  type LedMediaState,
  type LedWallConfig,
  type PieceFxConfig,
  type PieceLightMode,
  type PiecePyroMode,
  type VoxelBlock,
} from '../types/stage';
import { resolveEffectiveCalibration } from '../stage/calibration';
import { resolveDmxGroupDefs } from '../stage/dmxGroups';
import { resolvePieceFxConfig } from '../stage/fxResolver';
import {
  ALL_LASER_PATTERNS,
  getLaserPatternCode,
  getLaserPatternLabel,
  getSelectedSameFamilyIds,
  resolveRfxTargetIds,
  type RfxEditScope,
} from '../stage/laserPatterns';
import { DmxGroupManagerModal } from './DmxGroupManagerModal';
import {
  beamThicknessToAngleDeg,
  clampFloatingWindowPosition,
  computeAlignmentPatchForBlocks,
  computeAutoPatchUpdates,
  computeDmxPatchMap,
  countFireworkLaunchers,
  formatDmxAddress,
  getCenteredFloatingPosition,
  getFxSimpleTabForType,
  isAtmosFxType,
  isPyroFxTabType,
  panOffsetToDegrees,
  tiltOffsetToDegrees,
  type FloatingWindowPosition,
  type RigAlignmentPreset,
} from '../stage/fxSetupHelpers';

interface RfxPieceWindowProps {
  open: boolean;
  block: VoxelBlock | null;
  blocks: VoxelBlock[];
  selectedBlockIds?: string[];
  consoleState: ConsoleState;
  ledConfig: LedWallConfig;
  ledMediaState: LedMediaState;
  onClose: () => void;
  onUpdateBlockCalibration: (blockId: string, patch: Partial<FixtureCalibration>) => void;
  onBatchUpdateBlockCalibrations: (updates: Record<string, Partial<FixtureCalibration>>) => void;
  onUpdateBlockFxConfig: (blockId: string, patch: Partial<PieceFxConfig> | undefined) => void;
  onBatchUpdateBlockFxConfig?: (
    blockIds: string[],
    patch: Partial<PieceFxConfig> | undefined
  ) => void;
  onApplyRfxToSameType: (source: VoxelBlock) => void;
  onChangeConsole: (patch: Partial<ConsoleState>) => void;
  onChangeLedConfig: (patch: Partial<LedWallConfig>) => void;
  onUploadLedMedia: (file: File) => void;
  onClearLedMedia?: () => void;
  onAddBackstageMortars: (andFire?: boolean) => void;
  onFireFireworks: () => void;
}

const CATALOG_SHORT_LABEL_MAP = new Map<BlockType, string>(
  CATALOG_ITEMS.map((c) => [c.type, c.shortLabel])
);


const PRIMARY_LIGHT_MODES: Array<{ id: PieceLightMode; label: string }> = [
  { id: 'beam', label: 'Beam' },
  { id: 'wash', label: 'Wash' },
  { id: 'strobe', label: 'Strobe' },
  { id: 'blinder', label: 'Blinder' },
  { id: 'sweep', label: 'Sweep' },
  { id: 'circle', label: 'Circle' },
];

const EXTRA_LIGHT_MODES: Array<{ id: PieceLightMode; label: string }> = [
  { id: 'off', label: 'Off' },
  { id: 'inherit', label: 'Console' },
];

const PIECE_PYRO_MODES: Array<{ id: PiecePyroMode; label: string }> = [
  { id: 'active', label: 'Fire' },
  { id: 'pulse', label: 'Beat' },
  { id: 'off', label: 'Off' },
  { id: 'inherit', label: 'Console' },
];

const PIECE_COLOR_SWATCHES: Array<{ hex: string; label: string }> = [
  { hex: '#00f0ff', label: 'Cyan' },
  { hex: '#ff1e42', label: 'Red' },
  { hex: '#10ff70', label: 'Green' },
  { hex: '#a855f7', label: 'UV' },
  { hex: '#fbbf24', label: 'Gold' },
  { hex: '#ffffff', label: 'White' },
];

const ALIGNMENT_PRESETS: Array<{ id: RigAlignmentPreset; label: string; icon: string }> = [
  { id: 'parallel', label: 'Parallel', icon: '‖' },
  { id: 'fan_out', label: 'Fan Out', icon: '⋁' },
  { id: 'cross_aim', label: 'Cross', icon: '✕' },
  { id: 'center_focus', label: 'Center', icon: '◎' },
];

function getCopy(lang: AppLanguage) {
  if (lang === 'ar') {
    return {
      on: 'مشتغل',
      off: 'مطفي',
      reset: 'إعادة',
      applyAll: (n: number) => `الكل (${n})`,
      chop: 'تقطيع',
      pattern: 'الشكل / الحركة',
      morePatterns: 'أشكال أخرى',
      mode: 'الوضع',
      color: 'اللون',
      auto: 'تلقائي',
      intensity: 'القوة',
      speed: 'السرعة',
      spread: 'الانتشار',
      altitude: 'الارتفاع',
      testFire: 'تجربة النار الآن',
      addFire: '+2 وتشغيل',
      launchersReady: (n: number) => `${n} منصة جاهزة`,
      pyroReady: 'جهاز مؤثرات نارية',
      testBurst: 'تجربة البخّة',
      atmosReady: 'مؤثر ضباب / تبريد',
      uploadMedia: 'رفع فيديو MP4 أو صورة',
      brightness: 'السطوع',
      advanced: 'إعدادات متقدمة',
      advancedHint: 'التوجيه، DMX، الأمان، والمزيد',
      aim: 'التوجيه والزاوية',
      resetAim: 'إعادة التوجيه',
      mirror: 'مرآة L↔R',
      dmxGroup: 'مجموعة DMX',
      shellStyle: 'شكل القذيفة',
      ledMapping: 'توزيع الشاشة',
      unified: 'شاشة واحدة',
      perPanel: 'لكل لوحة',
      brandText: 'النص / اللوغو',
      autoPatch: 'توزيع DMX',
      safety: 'خط الأمان',
      solidStop: 'منع الاختراق',
      safetyHeight: 'ارتفاع الأمان',
      symmetry: 'محاذاة متناظرة',
      ivlSpread: 'انتشار IVL',
    };
  }
  if (lang === 'fr') {
    return {
      on: 'ON',
      off: 'OFF',
      reset: 'Reset',
      applyAll: (n: number) => `Tous (${n})`,
      chop: 'Chop',
      pattern: 'Motif',
      morePatterns: 'Autres motifs',
      mode: 'Mode',
      color: 'Couleur',
      auto: 'Auto',
      intensity: 'Intensité',
      speed: 'Vitesse',
      spread: 'Ouverture',
      altitude: 'Hauteur',
      testFire: 'Tester le tir',
      addFire: '+2 & Tir',
      launchersReady: (n: number) => `${n} lanceurs prêts`,
      pyroReady: 'Module Pyro',
      testBurst: 'Tester jet',
      atmosReady: 'Effet fumée / CO2',
      uploadMedia: 'Importer MP4 / Image',
      brightness: 'Luminosité',
      advanced: 'Avancé',
      advancedHint: 'Orientation, DMX, Sécurité',
      aim: 'Orientation & Angle',
      resetAim: 'Centrer',
      mirror: 'Miroir L↔R',
      dmxGroup: 'Groupe DMX',
      shellStyle: 'Style fusée',
      ledMapping: 'Mode écran',
      unified: 'Mur unifié',
      perPanel: 'Par dalle',
      brandText: 'Texte / Logo',
      autoPatch: 'Auto-Patch DMX',
      safety: 'Sécurité Laser',
      solidStop: 'Blocage solides',
      safetyHeight: 'Hauteur sécurité',
      symmetry: 'Alignement',
      ivlSpread: 'Ouverture IVL',
    };
  }
  return {
    on: 'ON',
    off: 'OFF',
    reset: 'Reset',
    applyAll: (n: number) => `All ${n}×`,
    chop: 'Chop',
    pattern: 'Pattern',
    morePatterns: 'More Patterns',
    mode: 'Mode',
    color: 'Color',
    auto: 'Auto',
    intensity: 'Intensity',
    speed: 'Speed',
    spread: 'Spread',
    altitude: 'Height',
    testFire: 'Test Fire',
    addFire: '+2 & Fire',
    launchersReady: (n: number) => `${n} Launchers Ready`,
    pyroReady: 'Stage Pyro Unit',
    testBurst: 'Test Burst',
    atmosReady: 'Cryo / Fog Unit',
    uploadMedia: 'Upload MP4 / Image',
    brightness: 'Brightness',
    advanced: 'More / Advanced',
    advancedHint: 'Aim, DMX, Safety & Rig',
    aim: 'Aim & Beam Angle',
    resetAim: 'Reset Aim',
    mirror: 'Mirror L↔R',
    dmxGroup: 'DMX Group',
    shellStyle: 'Shell Style',
    ledMapping: 'Screen Mapping',
    unified: 'Unified Wall',
    perPanel: 'Per Panel',
    brandText: 'Logo / Text',
    autoPatch: 'Auto-Patch DMX',
    safety: 'Safety Horizon',
    solidStop: 'Solid Stop',
    safetyHeight: 'Safety Height',
    symmetry: 'Rig Symmetry',
    ivlSpread: 'IVL Spread',
  };
}

interface RfxSliderProps {
  label: string;
  badgeText: string;
  value: number;
  min: number;
  max: number;
  step: number;
  accent?: 'cyan' | 'amber' | 'violet' | 'rose';
  bipolar?: boolean;
  ariaLabel: string;
  onChange: (value: number) => void;
}

const SLIDER_STYLES: Record<
  NonNullable<RfxSliderProps['accent']>,
  { fill: string; badge: string; thumb: string }
> = {
  cyan: {
    fill: 'from-sky-500 to-sky-600',
    badge: 'text-sky-800 border-sky-200 bg-sky-50',
    thumb: 'bg-white border-sky-600 shadow-sm',
  },
  amber: {
    fill: 'from-amber-400 to-amber-500',
    badge: 'text-amber-800 border-amber-200 bg-amber-50',
    thumb: 'bg-white border-amber-600 shadow-sm',
  },
  violet: {
    fill: 'from-violet-500 to-violet-600',
    badge: 'text-violet-800 border-violet-200 bg-violet-50',
    thumb: 'bg-white border-violet-600 shadow-sm',
  },
  rose: {
    fill: 'from-rose-500 to-rose-600',
    badge: 'text-rose-800 border-rose-200 bg-rose-50',
    thumb: 'bg-white border-rose-600 shadow-sm',
  },
};

const RfxSlider: React.FC<RfxSliderProps> = ({
  label,
  badgeText,
  value,
  min,
  max,
  step,
  accent = 'cyan',
  bipolar = false,
  ariaLabel,
  onChange,
}) => {
  const styles = SLIDER_STYLES[accent];
  const span = Math.max(0.0001, max - min);
  const pct = Math.max(0, Math.min(100, ((value - min) / span) * 100));
  const fillStyle: React.CSSProperties = bipolar
    ? pct >= 50
      ? { left: '50%', width: `${pct - 50}%` }
      : { left: `${pct}%`, width: `${50 - pct}%` }
    : { left: '0%', width: `${pct}%` };

  return (
    <div className="flex flex-col gap-1 select-none">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-700 truncate">{label}</span>
        <span
          className={`px-1.5 py-0.5 rounded border font-mono-tabular text-[10px] font-bold leading-none whitespace-nowrap ${styles.badge}`}
        >
          {badgeText}
        </span>
      </div>
      <div className="relative h-7 rounded-lg bg-slate-100 border border-slate-200 shadow-inner overflow-hidden flex items-center px-1.5">
        {bipolar && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1 bottom-1 w-px bg-slate-400/60"
          />
        )}
        <div className="pointer-events-none relative w-full h-1.5 rounded-full bg-slate-200 overflow-hidden">
          <div
            className={`absolute top-0 bottom-0 rounded-full bg-gradient-to-r transition-[left,width] duration-75 ${styles.fill}`}
            style={fillStyle}
          />
        </div>
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-4.5 rounded-sm border-2 transition-[left] duration-75 ${styles.thumb}`}
          style={{ left: `calc(${pct}% * 0.92 + 4%)` }}
        />
        <input
          type="range"
          aria-label={ariaLabel}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
        />
      </div>
    </div>
  );
};

function getFriendlyLabel(type: BlockType, lang: AppLanguage): string {
  const item = CATALOG_ITEMS.find((c) => c.type === type);
  if (lang === 'ar' && type === 'led_wall') return 'شاشة LED';
  return item?.shortLabel ?? CATALOG_SHORT_LABEL_MAP.get(type) ?? type;
}

export const RfxPieceWindow: React.FC<RfxPieceWindowProps> = ({
  open,
  block,
  blocks,
  selectedBlockIds = [],
  consoleState,
  ledConfig,
  ledMediaState,
  onClose,
  onUpdateBlockCalibration,
  onBatchUpdateBlockCalibrations,
  onUpdateBlockFxConfig,
  onBatchUpdateBlockFxConfig,
  onApplyRfxToSameType,
  onChangeConsole,
  onChangeLedConfig,
  onUploadLedMedia,
  onClearLedMedia,
  onAddBackstageMortars,
  onFireFireworks,
}) => {
  const { language, t } = useI18n();
  const c = getCopy(language);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const windowRef = useRef<HTMLDivElement | null>(null);

  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [dmxManagerOpen, setDmxManagerOpen] = useState(false);
  const [editScope, setEditScope] = useState<RfxEditScope>('single');
  const dmxGroupDefs = useMemo(() => resolveDmxGroupDefs(consoleState), [consoleState]);
  const [winPos, setWinPos] = useState<FloatingWindowPosition>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 760;
    return clampFloatingWindowPosition({
      x: Math.max(12, vw - 356),
      y: 68,
      width: Math.min(344, vw - 16),
      height: Math.min(460, vh - 110),
      viewportWidth: vw,
      viewportHeight: vh,
    });
  });

  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    const handleResize = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const rect = windowRef.current?.getBoundingClientRect();
      const panelW = rect?.width || Math.min(344, vw - 16);
      const panelH = rect?.height || Math.min(460, vh - 96);
      setWinPos((prev) =>
        clampFloatingWindowPosition({
          x: prev.x,
          y: prev.y,
          width: panelW,
          height: panelH,
          viewportWidth: vw,
          viewportHeight: vh,
        })
      );
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const dmxPatchMap = useMemo(() => computeDmxPatchMap(blocks), [blocks]);

  const sameTypeCount = useMemo(() => {
    if (!block) return 0;
    return blocks.filter((b) => b.type === block.type).length;
  }, [blocks, block]);

  const allLasersCount = useMemo(
    () => blocks.filter((b) => isProLaserType(b.type)).length,
    [blocks]
  );

  const selectedSameFamilyIds = useMemo(
    () => getSelectedSameFamilyIds({ activeBlock: block, selectedBlockIds, allBlocks: blocks }),
    [block, selectedBlockIds, blocks]
  );

  useEffect(() => {
    if (!open || !block) return;
    if (selectedSameFamilyIds.length > 1) {
      setEditScope('selected');
    } else {
      setEditScope('single');
    }
  }, [open, block?.id, selectedSameFamilyIds.length]);

  const activeScope: RfxEditScope = useMemo(() => {
    if (editScope === 'selected' && selectedSameFamilyIds.length <= 1) return 'single';
    if (editScope === 'all_lasers' && (!block || !isProLaserType(block.type) || allLasersCount <= 1)) {
      return 'single';
    }
    if (editScope === 'all_same' && sameTypeCount <= 1) return 'single';
    return editScope;
  }, [editScope, selectedSameFamilyIds.length, block, allLasersCount, sameTypeCount]);

  const targetIds = useMemo(
    () =>
      resolveRfxTargetIds({
        activeBlock: block,
        selectedBlockIds,
        allBlocks: blocks,
        scope: activeScope,
      }),
    [block, selectedBlockIds, blocks, activeScope]
  );

  const mortarCount = useMemo(() => countFireworkLaunchers(blocks), [blocks]);

  if (!open || !block) return null;

  const isLaser = isProLaserType(block.type);
  const isLedWall = isAnyLedWallType(block.type);
  const isPyro = isPyroFxTabType(block.type);
  const isAtmos = isAtmosFxType(block.type);
  const isLight = !isLaser && !isLedWall && !isPyro && !isAtmos;

  const applyFxPatch = (patch: Partial<PieceFxConfig> | undefined) => {
    if (targetIds.length > 1 && onBatchUpdateBlockFxConfig) {
      onBatchUpdateBlockFxConfig(targetIds, patch);
    } else if (targetIds.length > 1) {
      for (const id of targetIds) onUpdateBlockFxConfig(id, patch);
    } else {
      onUpdateBlockFxConfig(block.id, patch);
    }
  };

  const applyCalPatch = (patch: Partial<FixtureCalibration>) => {
    if (targetIds.length > 1) {
      const updates: Record<string, Partial<FixtureCalibration>> = {};
      for (const id of targetIds) updates[id] = patch;
      onBatchUpdateBlockCalibrations(updates);
    } else {
      onUpdateBlockCalibration(block.id, patch);
    }
  };

  const cal = resolveEffectiveCalibration(block, consoleState);
  const pieceFx = resolvePieceFxConfig(block, consoleState);
  const rawFx = block.fxConfig ?? {};
  const dmxAddr =
    block.calibration?.dmxUniverse && block.calibration?.dmxChannel
      ? formatDmxAddress(block.calibration.dmxUniverse, block.calibration.dmxChannel)
      : dmxPatchMap.get(block.id)?.formatted ?? formatDmxAddress(1, 1);

  const label = getFriendlyLabel(block.type, language);
  const mirrorEnabled = Boolean(consoleState.mirrorRigEditing);
  const safetyEnabled = Boolean(consoleState.laserSafetyEnabled);
  const safetyHeight = Math.max(0.5, Math.min(5.0, consoleState.laserSafetyHeight ?? 1.8));
  const panDeg = panOffsetToDegrees(cal.panOffset);
  const tiltDeg = tiltOffsetToDegrees(cal.tiltOffset);
  const beamAngleDeg = beamThicknessToAngleDeg(cal.beamThickness);
  const isVideoPlaying = ledConfig.videoPlaying ?? true;
  const isUnifiedWall = (ledConfig.mappingMode ?? 'unified') === 'unified';
  const showColor = rawFx.color ?? pieceFx.color ?? '#00f0ff';
  const unitTab = getFxSimpleTabForType(block.type);

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: winPos.x,
      startY: winPos.y,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const rect = windowRef.current?.getBoundingClientRect();
    const panelW = rect?.width || Math.min(344, window.innerWidth - 16);
    const panelH = rect?.height || Math.min(460, window.innerHeight - 96);
    setWinPos(
      clampFloatingWindowPosition({
        x: drag.startX + (e.clientX - drag.startClientX),
        y: drag.startY + (e.clientY - drag.startClientY),
        width: panelW,
        height: panelH,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      })
    );
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
    }
  };

  const handleCenterWindow = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const rect = windowRef.current?.getBoundingClientRect();
    const panelW = rect?.width || Math.min(344, vw - 16);
    const panelH = rect?.height || Math.min(460, vh - 96);
    setWinPos(
      getCenteredFloatingPosition({
        width: panelW,
        height: panelH,
        viewportWidth: vw,
        viewportHeight: vh,
      })
    );
  };

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadLedMedia(file);
    e.target.value = '';
  };

  const handleAutoPatch = () => {
    const autoUpdates = computeAutoPatchUpdates(blocks);
    if (autoUpdates.length === 0) return;
    const record: Record<string, Partial<FixtureCalibration>> = {};
    for (const u of autoUpdates) {
      record[u.id] = { dmxUniverse: u.dmxUniverse, dmxChannel: u.dmxChannel };
    }
    onBatchUpdateBlockCalibrations(record);
  };

  const handleApplyAlignment = (preset: RigAlignmentPreset) => {
    const patches = computeAlignmentPatchForBlocks(blocks, unitTab, preset);
    if (patches.length === 0) {
      onUpdateBlockCalibration(block.id, { panOffset: 0, tiltOffset: 0 });
      return;
    }
    const record: Record<string, Partial<FixtureCalibration>> = {};
    for (const p of patches) {
      record[p.id] = { panOffset: p.panOffset, tiltOffset: p.tiltOffset };
    }
    onBatchUpdateBlockCalibrations(record);
  };

  const handleTriggerAtmosBurst = () => {
    onChangeConsole({ masterPower: true });
    if (block.type === 'low_fog_chiller' || block.type === 'haze_machine') {
      onChangeConsole({
        masterPower: true,
        megaSmokeActive: !consoleState.megaSmokeActive,
      });
      return;
    }
    onChangeConsole({ masterPower: true, cryoBurst: true });
    window.setTimeout(() => {
      onChangeConsole({ cryoBurst: false });
    }, 1600);
  };

  return (
    <>
      <input
        ref={mediaInputRef}
        type="file"
        accept={LED_MEDIA_FILE_ACCEPT}
        onChange={handleMediaChange}
        className="hidden"
        aria-label="Upload Video or Image for LED Screen"
      />

      <div
        ref={windowRef}
        data-testid="rfx-piece-window"
        role="dialog"
        aria-label={`FX Controls — ${label}`}
        style={{ transform: `translate3d(${winPos.x}px, ${winPos.y}px, 0)` }}
        className="fixed top-0 left-0 z-50 w-[min(calc(100vw-16px),344px)] max-h-[min(76dvh,580px)] flex flex-col rounded-2xl bg-white/97 border border-slate-200 shadow-[0_24px_60px_rgba(15,23,42,0.3)] text-slate-900 overflow-hidden backdrop-blur-md"
      >
        {/* Minimal Draggable Header */}
        <div
          onPointerDown={handleHeaderPointerDown}
          onPointerMove={handleHeaderPointerMove}
          onPointerUp={handleHeaderPointerUp}
          onPointerCancel={handleHeaderPointerUp}
          className="flex items-center justify-between gap-2 px-3 py-2.5 bg-slate-50 border-b border-slate-200 cursor-grab active:cursor-grabbing select-none shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <GripHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="px-1.5 py-0.5 rounded bg-violet-600 text-white text-[10px] font-display font-bold tracking-wide shrink-0">
              FX
            </span>
            <span className="text-xs font-display font-bold text-slate-900 truncate">
              {label}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCenterWindow}
              title="Center FX Window"
              aria-label="Center FX Window"
              className="w-7 h-7 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-slate-500 flex items-center justify-center cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="rfx-close-btn"
              onClick={onClose}
              aria-label="Close FX Window"
              className="w-7 h-7 rounded-lg bg-white hover:bg-rose-50 border border-slate-200 hover:border-rose-300 text-slate-600 hover:text-rose-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Focused Simple Controls Body */}
        <div className="flex-1 min-h-0 overflow-y-auto console-scroll p-3 flex flex-col gap-3">
          {/* 0. Target Scope Bar: Edit 1 / Selected N / All */}
          {(selectedSameFamilyIds.length > 1 ||
            (isLaser ? allLasersCount > 1 : sameTypeCount > 1)) && (
            <div
              data-testid="rfx-scope-bar"
              className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                data-testid="rfx-scope-single"
                onClick={() => setEditScope('single')}
                aria-pressed={activeScope === 'single'}
                className={`flex-1 h-7 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  activeScope === 'single'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900 border border-transparent'
                }`}
              >
                {language === 'ar' ? 'هذا (1)' : 'This (1)'}
              </button>
              {selectedSameFamilyIds.length > 1 && (
                <button
                  type="button"
                  data-testid="rfx-scope-selected"
                  onClick={() => setEditScope('selected')}
                  aria-pressed={activeScope === 'selected'}
                  className={`flex-1 h-7 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    activeScope === 'selected'
                      ? 'bg-sky-600 text-white shadow-xs border border-sky-700'
                      : 'text-sky-800 hover:bg-sky-50 border border-transparent'
                  }`}
                >
                  {language === 'ar'
                    ? `المحدد (${selectedSameFamilyIds.length})`
                    : `Selected (${selectedSameFamilyIds.length})`}
                </button>
              )}
              {(isLaser ? allLasersCount > 1 : sameTypeCount > 1) && (
                <button
                  type="button"
                  data-testid="rfx-scope-all"
                  onClick={() => setEditScope(isLaser ? 'all_lasers' : 'all_same')}
                  aria-pressed={activeScope === 'all_lasers' || activeScope === 'all_same'}
                  className={`flex-1 h-7 px-2 rounded-lg text-[10.5px] font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    activeScope === 'all_lasers' || activeScope === 'all_same'
                      ? 'bg-violet-600 text-white shadow-xs border border-violet-700'
                      : 'text-violet-800 hover:bg-violet-50 border border-transparent'
                  }`}
                >
                  {language === 'ar'
                    ? `الكل (${isLaser ? allLasersCount : sameTypeCount})`
                    : `All (${isLaser ? allLasersCount : sameTypeCount})`}
                </button>
              )}
            </div>
          )}

          {/* 1. Primary Action Row: Big ON/OFF + Chop (optional) + All Same + Reset */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyFxPatch({ enabled: !pieceFx.enabled })}
              aria-pressed={pieceFx.enabled}
              className={`h-9 px-3.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors flex-1 ${
                pieceFx.enabled
                  ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                  : 'bg-rose-50 border-rose-300 text-rose-700'
              }`}
            >
              {pieceFx.enabled ? c.on : c.off}
              {targetIds.length > 1 ? ` · ${targetIds.length}×` : ''}
            </button>

            {(isLaser || isLight) && (
              <button
                type="button"
                onClick={() => applyFxPatch({ chop: !pieceFx.chop })}
                aria-pressed={pieceFx.chop}
                className={`h-9 px-3 rounded-xl border text-[11px] font-bold cursor-pointer ${
                  pieceFx.chop
                    ? 'bg-amber-500 border-amber-600 text-slate-950'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                {c.chop}
              </button>
            )}

            {sameTypeCount > 1 && (
              <button
                type="button"
                data-testid="rfx-apply-all-same-btn"
                onClick={() => onApplyRfxToSameType(block)}
                title="Copy this piece's full settings to all identical units"
                className="h-9 px-2.5 rounded-xl bg-violet-50 hover:bg-violet-100 border border-violet-300 text-[11px] font-bold text-violet-800 cursor-pointer whitespace-nowrap"
              >
                {c.applyAll(sameTypeCount)}
              </button>
            )}

            <button
              type="button"
              onClick={() => applyFxPatch(undefined)}
              title={c.reset}
              aria-label={c.reset}
              className="h-9 w-9 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* 2. Essential Category Controls — ALL P1..P17 Laser Patterns as Compact Numbered Squares */}
          {isLaser && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold text-slate-500">
                  {c.pattern} ({ALL_LASER_PATTERNS.length})
                </span>
                <span
                  data-testid="rfx-active-pattern-readout"
                  className="font-mono-tabular text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded whitespace-nowrap"
                >
                  {getLaserPatternCode(rawFx.laserPattern)} ·{' '}
                  {getLaserPatternLabel(rawFx.laserPattern, language)}
                </span>
              </div>
              <div className="grid grid-cols-9 gap-0.5">
                {ALL_LASER_PATTERNS.map((m) => {
                  const active = rawFx.laserPattern === m.id;
                  const patName = language === 'ar' ? m.labelAr : m.label;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      data-testid={`rfx-laser-pat-${m.code.toLowerCase()}`}
                      aria-pressed={active}
                      aria-label={`${m.code} ${patName}`}
                      title={`${m.code} — ${patName}`}
                      onClick={() =>
                        applyFxPatch({
                          laserPattern: m.id,
                          enabled: true,
                        })
                      }
                      className={`h-6 rounded border font-mono-tabular text-[8.5px] font-extrabold cursor-pointer transition-colors flex items-center justify-center ${
                        active
                          ? 'bg-sky-600 border-sky-700 text-white shadow-xs ring-1 ring-sky-300'
                          : m.essential
                          ? 'bg-sky-50/70 hover:bg-sky-100 border-sky-200 text-sky-900'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.code}
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="rfx-laser-pat-auto"
                  aria-pressed={!rawFx.laserPattern}
                  title={language === 'ar' ? 'تلقائي (من الكونسول)' : 'Auto (Follow Console)'}
                  onClick={() => applyFxPatch({ laserPattern: undefined })}
                  className={`h-6 rounded border font-mono-tabular text-[7.5px] font-bold cursor-pointer transition-colors flex items-center justify-center ${
                    !rawFx.laserPattern
                      ? 'bg-violet-600 border-violet-700 text-white'
                      : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  AUT
                </button>
              </div>
              <div className="flex items-center justify-between gap-1 text-[9.5px] text-slate-400">
                <span>
                  {language === 'ar'
                    ? `يُطبّق على: ${targetIds.length} ${targetIds.length === 1 ? 'ليزر' : 'أجهزة ليزر'}`
                    : `Applies to: ${targetIds.length} laser${targetIds.length === 1 ? '' : 's'}`}
                </span>
                <button
                  type="button"
                  onClick={() => applyFxPatch({ laserPattern: 'blackout' })}
                  className={`px-1.5 py-0.5 rounded border text-[9.5px] font-bold cursor-pointer ${
                    rawFx.laserPattern === 'blackout'
                      ? 'bg-rose-600 border-rose-700 text-white'
                      : 'bg-slate-50 hover:bg-rose-50 border-slate-200 text-slate-600 hover:text-rose-700'
                  }`}
                >
                  {language === 'ar' ? 'إطفاء' : 'Blackout'}
                </button>
              </div>
            </div>
          )}

          {isLight && (
            <div className="flex flex-col gap-1.5">
              <span className="text-[10.5px] font-bold text-slate-500">{c.mode}</span>
              <div className="grid grid-cols-3 gap-1.5">
                {PRIMARY_LIGHT_MODES.map((m) => {
                  const active = rawFx.lightMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        applyFxPatch({
                          lightMode: m.id,
                          enabled: true,
                        })
                      }
                      className={`h-8.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer truncate transition-colors ${
                        active
                          ? 'bg-amber-500 border-amber-600 text-slate-950 font-bold'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isPyro && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  data-testid="rfx-test-salvo-btn"
                  onClick={onFireFireworks}
                  className="flex-1 h-9.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{c.testFire}</span>
                </button>
                {mortarCount === 0 && (
                  <button
                    type="button"
                    onClick={() => onAddBackstageMortars(true)}
                    className="h-9.5 px-2.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-900 text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{c.addFire}</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {PIECE_PYRO_MODES.map((m) => {
                  const active =
                    m.id === 'inherit'
                      ? !rawFx.pyroMode || rawFx.pyroMode === 'inherit'
                      : rawFx.pyroMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        applyFxPatch({
                          pyroMode: m.id,
                          ...(m.id !== 'inherit' && m.id !== 'off' ? { enabled: true } : {}),
                        })
                      }
                      className={`h-8 px-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer truncate ${
                        active
                          ? 'bg-rose-600 border-rose-700 text-white'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>

              <RfxSlider
                label={c.altitude}
                badgeText={`${Math.round((consoleState.fireworkAltitude ?? 1) * 100)}%`}
                ariaLabel="Firework Burst Altitude"
                value={consoleState.fireworkAltitude ?? 1}
                min={0.65}
                max={1.5}
                step={0.05}
                accent="amber"
                onChange={(val) => onChangeConsole({ fireworkAltitude: val })}
              />
            </div>
          )}

          {isAtmos && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={handleTriggerAtmosBurst}
                className="w-full h-9.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Flame className="w-3.5 h-3.5" />
                <span>{c.testBurst}</span>
              </button>
              <div className="grid grid-cols-4 gap-1.5">
                {PIECE_PYRO_MODES.map((m) => {
                  const active =
                    m.id === 'inherit'
                      ? !rawFx.pyroMode || rawFx.pyroMode === 'inherit'
                      : rawFx.pyroMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        applyFxPatch({
                          pyroMode: m.id,
                          ...(m.id !== 'inherit' && m.id !== 'off' ? { enabled: true } : {}),
                        })
                      }
                      className={`h-8 px-1.5 rounded-xl border text-[11px] font-semibold cursor-pointer truncate ${
                        active
                          ? 'bg-sky-600 border-sky-700 text-white'
                          : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                      }`}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {isLedWall && (
            <div className="flex flex-col gap-2.5">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  className="flex-1 h-9.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{c.uploadMedia}</span>
                </button>
                {ledMediaState.kind !== 'none' && (
                  <>
                    <button
                      type="button"
                      onClick={() => onChangeLedConfig({ videoPlaying: !isVideoPlaying })}
                      aria-label={isVideoPlaying ? 'Pause LED video' : 'Play LED video'}
                      className="w-9.5 h-9.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 flex items-center justify-center cursor-pointer"
                    >
                      {isVideoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>
                    {onClearLedMedia && (
                      <button
                        type="button"
                        onClick={onClearLedMedia}
                        aria-label="Clear LED media"
                        className="w-9.5 h-9.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 flex items-center justify-center cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </>
                )}
              </div>

              {ledMediaState.kind !== 'none' && (
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between text-[11px] text-slate-600">
                  <span className="truncate font-semibold text-slate-800">
                    {ledMediaState.name}
                  </span>
                  {ledMediaState.sizeBytes && (
                    <span className="font-mono-tabular shrink-0 ml-2">
                      {formatMediaFileSize(ledMediaState.sizeBytes)}
                    </span>
                  )}
                </div>
              )}

              <RfxSlider
                label={c.brightness}
                badgeText={`${Math.round((consoleState.ledBrightness ?? 1) * 100)}%`}
                ariaLabel="LED Screen Brightness"
                value={consoleState.ledBrightness ?? 1}
                min={0.1}
                max={2}
                step={0.05}
                accent="cyan"
                onChange={(val) => onChangeConsole({ ledBrightness: val })}
              />
            </div>
          )}

          {/* 3. Color Row + 2 Essential Sliders (Intensity / Speed) */}
          {!isLedWall && (
            <div className="flex flex-col gap-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-bold text-slate-500">{c.color}</span>
                <div className="flex items-center gap-1.5">
                  {PIECE_COLOR_SWATCHES.map((sw) => {
                    const active = rawFx.color?.toLowerCase() === sw.hex.toLowerCase();
                    return (
                      <button
                        key={sw.hex}
                        type="button"
                        onClick={() => applyFxPatch({ color: sw.hex })}
                        title={sw.label}
                        aria-label={`Color ${sw.label}`}
                        className={`w-6 h-6 rounded-full border cursor-pointer transition-transform ${
                          active ? 'scale-110 ring-2 ring-sky-500 border-white' : 'border-slate-300'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={showColor}
                    onChange={(e) => applyFxPatch({ color: e.target.value })}
                    aria-label="Custom Unit Color"
                    className="w-6 h-6 rounded-md border border-slate-300 cursor-pointer p-0 bg-transparent"
                  />
                  {rawFx.color && (
                    <button
                      type="button"
                      onClick={() => applyFxPatch({ color: undefined })}
                      className="text-[10.5px] font-bold text-slate-500 hover:text-slate-900 px-1 cursor-pointer"
                    >
                      {c.auto}
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <RfxSlider
                  label={c.intensity}
                  badgeText={`${Math.round(pieceFx.intensityMul * 100)}%`}
                  ariaLabel="Unit Intensity"
                  value={pieceFx.intensityMul}
                  min={0.1}
                  max={2}
                  step={0.05}
                  accent="amber"
                  onChange={(val) => applyFxPatch({ intensityMul: val })}
                />
                <RfxSlider
                  label={c.speed}
                  badgeText={`${Math.round(pieceFx.speedMul * 100)}%`}
                  ariaLabel="Unit Speed"
                  value={pieceFx.speedMul}
                  min={0.25}
                  max={2.2}
                  step={0.05}
                  accent="cyan"
                  onChange={(val) => applyFxPatch({ speedMul: val })}
                />
              </div>
            </div>
          )}

          {/* 4. Collapsible Advanced Drawer (Everything secondary tucked cleanly away!) */}
          <div className="pt-1 border-t border-slate-100 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setAdvancedOpen((v) => !v)}
              aria-expanded={advancedOpen}
              className="w-full h-8 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-bold text-slate-700 flex items-center justify-between cursor-pointer"
            >
              <span className="flex items-center gap-1.5 min-w-0 truncate">
                <SlidersHorizontal className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                <span>{c.advanced}</span>
                <span className="text-[10px] font-medium text-slate-400 truncate hidden sm:inline">
                  · {c.advancedHint}
                </span>
              </span>
              {advancedOpen ? (
                <ChevronUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>

            {advancedOpen && (
              <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col gap-3">
                {isLaser && block.type === 'ivl_photon' && (
                  <RfxSlider
                    label={c.ivlSpread}
                    badgeText={`${Math.round((consoleState.ivlCurtainTilt ?? 0.15) * 100)}%`}
                    ariaLabel="IVL Curtain Spread"
                    value={consoleState.ivlCurtainTilt ?? 0.15}
                    min={-1}
                    max={1}
                    step={0.02}
                    bipolar
                    accent="violet"
                    onChange={(val) => onChangeConsole({ ivlCurtainTilt: val })}
                  />
                )}

                {(isLaser && block.type === 'kvant_logolas') || isLedWall ? (
                  <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200">
                    {isLedWall ? (
                      <Tv className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    ) : (
                      <Type className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    )}
                    <input
                      type="text"
                      maxLength={isLedWall ? 18 : 14}
                      value={consoleState.logoLasText ?? 'BEYOND3D'}
                      onChange={(e) => onChangeConsole({ logoLasText: e.target.value })}
                      placeholder={c.brandText}
                      aria-label={c.brandText}
                      className="flex-1 bg-transparent text-xs font-semibold text-slate-900 outline-none"
                    />
                  </div>
                ) : null}

                {isLight && (
                  <div className="grid grid-cols-2 gap-1.5">
                    {EXTRA_LIGHT_MODES.map((m) => {
                      const active =
                        m.id === 'inherit'
                          ? !rawFx.lightMode || rawFx.lightMode === 'inherit'
                          : rawFx.lightMode === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => applyFxPatch({ lightMode: m.id })}
                          className={`h-7 px-2 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-amber-500 border-amber-600 text-slate-950 font-bold'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {isPyro && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-500">{c.shellStyle}</span>
                    <div className="grid grid-cols-3 gap-1">
                      {FIREWORK_STYLE_OPTIONS.map((opt) => {
                        const active = (consoleState.fireworkStyle ?? 'auto') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              onChangeConsole({ fireworkStyle: opt.id as FireworkStyleId })
                            }
                            className={`h-7 px-1.5 rounded-lg border text-[10px] font-semibold cursor-pointer truncate ${
                              active
                                ? 'bg-amber-500 border-amber-600 text-white font-bold'
                                : 'bg-white border-slate-200 text-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {isLedWall && (
                  <div className="flex flex-col gap-1">
                    <span className="text-[10px] font-bold text-slate-500">{c.ledMapping}</span>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onChangeLedConfig({ mappingMode: 'unified' })}
                        className={`h-7 px-2 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                          isUnifiedWall
                            ? 'bg-violet-600 border-violet-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {c.unified}
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeLedConfig({ mappingMode: 'per_panel' })}
                        className={`h-7 px-2 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                          !isUnifiedWall
                            ? 'bg-violet-600 border-violet-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        {c.perPanel}
                      </button>
                    </div>
                  </div>
                )}

                {/* Spread Slider (Non-LED) */}
                {!isLedWall && (
                  <RfxSlider
                    label={c.spread}
                    badgeText={`${Math.round(pieceFx.spreadMul * 100)}%`}
                    ariaLabel="Unit Beam Spread"
                    value={pieceFx.spreadMul}
                    min={0.25}
                    max={2.2}
                    step={0.05}
                    accent="violet"
                    onChange={(val) => applyFxPatch({ spreadMul: val })}
                  />
                )}

                {/* Aim & Calibration (Lasers & Lights) */}
                {(isLaser || isLight) && (
                  <div className="flex flex-col gap-2 pt-2 border-t border-slate-200">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold text-slate-500 flex items-center gap-1">
                        <Move className="w-3 h-3 text-sky-600" />
                        <span>{c.aim}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          applyCalPatch({
                            panOffset: 0,
                            tiltOffset: 0,
                            beamThickness: 1,
                            invertPan: false,
                            invertTilt: false,
                          })
                        }
                        className="text-[10px] font-semibold text-sky-700 hover:underline cursor-pointer"
                      >
                        {c.resetAim}
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <RfxSlider
                        label={t.panLabel}
                        badgeText={`${panDeg > 0 ? '+' : ''}${panDeg}°`}
                        ariaLabel={t.panLabel}
                        value={cal.panOffset}
                        min={-1.6}
                        max={1.6}
                        step={0.02}
                        bipolar
                        accent="cyan"
                        onChange={(val) => applyCalPatch({ panOffset: val })}
                      />
                      <RfxSlider
                        label={t.tiltLabel}
                        badgeText={`${tiltDeg > 0 ? '+' : ''}${tiltDeg}°`}
                        ariaLabel={t.tiltLabel}
                        value={cal.tiltOffset}
                        min={-1.2}
                        max={1.2}
                        step={0.02}
                        bipolar
                        accent="amber"
                        onChange={(val) => applyCalPatch({ tiltOffset: val })}
                      />
                    </div>

                    <RfxSlider
                      label={t.beamAngleLabel}
                      badgeText={`${beamAngleDeg}°`}
                      ariaLabel={t.beamAngleLabel}
                      value={cal.beamThickness}
                      min={0.35}
                      max={2.4}
                      step={0.05}
                      accent="violet"
                      onChange={(val) => applyCalPatch({ beamThickness: val })}
                    />

                    <div className="grid grid-cols-3 gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          applyCalPatch({ invertPan: !cal.invertPan })
                        }
                        aria-pressed={cal.invertPan}
                        className={`h-7 px-1.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                          cal.invertPan
                            ? 'bg-sky-600 border-sky-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <FlipHorizontal className="w-3 h-3" />
                        <span>Pan</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          applyCalPatch({ invertTilt: !cal.invertTilt })
                        }
                        aria-pressed={cal.invertTilt}
                        className={`h-7 px-1.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                          cal.invertTilt
                            ? 'bg-amber-500 border-amber-600 text-slate-950 font-bold'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <FlipVertical className="w-3 h-3" />
                        <span>Tilt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeConsole({ mirrorRigEditing: !mirrorEnabled })}
                        aria-pressed={mirrorEnabled}
                        className={`h-7 px-1.5 rounded-lg border text-[10px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                          mirrorEnabled
                            ? 'bg-violet-600 border-violet-700 text-white'
                            : 'bg-white border-slate-200 text-slate-700'
                        }`}
                      >
                        <FlipHorizontal className="w-3 h-3" />
                        <span>L↔R</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* DMX Group */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
                    <span>{c.dmxGroup} ({dmxGroupDefs.length})</span>
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-tabular text-sky-700">{dmxAddr}</span>
                      <button
                        type="button"
                        data-testid="rfx-manage-dmx-groups-btn"
                        onClick={() => setDmxManagerOpen(true)}
                        className="px-1.5 py-0.5 rounded bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[9.5px] font-bold cursor-pointer"
                      >
                        {language === 'ar' ? 'تعديل / إضافة' : 'Manage'}
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {dmxGroupDefs.map((grp) => {
                      const active = cal.dmxGroup === grp.id;
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => applyCalPatch({ dmxGroup: grp.id })}
                          style={
                            active
                              ? { backgroundColor: grp.color, borderColor: grp.color }
                              : undefined
                          }
                          className={`h-7 px-2 rounded-lg border text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer ${
                            active
                              ? 'text-white shadow-xs'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: active ? '#ffffff' : grp.color }}
                          />
                          <span className="truncate max-w-[92px]">{grp.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Rig Global Tools */}
                <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200">
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={handleAutoPatch}
                      className="h-7 px-2 rounded-lg bg-white hover:bg-sky-50 border border-slate-200 text-[10px] font-bold text-slate-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Hash className="w-3 h-3 text-sky-600" />
                      <span>{c.autoPatch}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeConsole({ laserSafetyEnabled: !safetyEnabled })
                      }
                      aria-pressed={safetyEnabled}
                      className={`h-7 px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer ${
                        safetyEnabled
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      <ShieldAlert className="w-3 h-3" />
                      <span>{c.safety}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeConsole({
                          laserOcclusion: consoleState.laserOcclusion === false,
                        })
                      }
                      aria-pressed={consoleState.laserOcclusion !== false}
                      className={`h-7 px-2 rounded-lg border text-[10px] font-semibold cursor-pointer ${
                        consoleState.laserOcclusion !== false
                          ? 'bg-violet-600 border-violet-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700'
                      }`}
                    >
                      {c.solidStop}
                    </button>
                  </div>

                  {safetyEnabled && (
                    <RfxSlider
                      label={c.safetyHeight}
                      badgeText={`${safetyHeight.toFixed(1)}m`}
                      ariaLabel="Laser Safety Horizon Height"
                      value={safetyHeight}
                      min={0.5}
                      max={5.0}
                      step={0.1}
                      accent="rose"
                      onChange={(val) => onChangeConsole({ laserSafetyHeight: val })}
                    />
                  )}

                  <div className="flex flex-col gap-1">
                    <span className="text-[9.5px] font-bold text-slate-400">{c.symmetry}</span>
                    <div className="grid grid-cols-4 gap-1">
                      {ALIGNMENT_PRESETS.map((ap) => (
                        <button
                          key={ap.id}
                          type="button"
                          onClick={() => handleApplyAlignment(ap.id)}
                          className="h-7 px-1 rounded-lg bg-white hover:bg-sky-50 border border-slate-200 text-[10px] font-semibold text-slate-700 flex items-center justify-center gap-0.5 cursor-pointer"
                        >
                          <span>{ap.icon}</span>
                          <span>{ap.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      <DmxGroupManagerModal
        open={dmxManagerOpen}
        blocks={blocks}
        consoleState={consoleState}
        initialGroupId={cal.dmxGroup}
        onClose={() => setDmxManagerOpen(false)}
        onChangeConsole={onChangeConsole}
        onBatchUpdateBlockCalibrations={onBatchUpdateBlockCalibrations}
      />
    </>
  );
};
