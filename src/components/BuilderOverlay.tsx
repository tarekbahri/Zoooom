import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Anchor,
  Aperture,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  Box,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  CloudFog,
  Columns3,
  Copy,
  CornerUpRight,
  Cpu,
  Crosshair,
  Disc3,
  Eraser,
  Eye,
  EyeOff,
  Film,
  Flame,
  FlipHorizontal2,
  FolderOpen,
  Hexagon,
  Landmark,
  Layers,
  LayoutGrid,
  Lightbulb,
  Magnet,
  Minus,
  Monitor,
  Move,
  Plus,
  Radio,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  ScanLine,
  Search,
  Shield,
  Skull,
  Sliders,
  Smartphone,
  Snowflake,
  Sparkles,
  Speaker,
  Sun,
  Tent,
  Trash2,
  Triangle,
  Type,
  Undo2,
  Upload,
  Users,
  Volume2,
  Waves,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  ARENA_FLOOR_PRESETS,
  ARENA_SKY_MOODS,
  CATALOG_ITEMS,
  GOBO_PATTERNS,
  TRUSS_SUBMENU_ITEMS,
  VENUE_SURROUNDINGS,
  WRISTBAND_MODES,
  getArenaFloorPreset,
  getPitchFlipAngles,
  isAnyLedWallType,
  isControlSystemType,
  isCrowdOrBarrierType,
  isExpandedLedScreenType,
  isExpandedLightingFxType,
  isExpandedScenicType,
  isExpandedStageDeckType,
  isExpandedTrussType,
  isHybridStrobeType,
  isKineticSystemType,
  isPixelBarType,
  isProLaserType,
  isRiggingHardwareType,
  isTrussType,
  type AppMode,
  type ArenaFloorId,
  type ArenaSkyMoodId,
  type BlockType,
  type BuilderCategory,
  type ConsoleState,
  type GoboPatternId,
  type LedMediaState,
  type LedWallConfig,
  type PitchFlipMode,
  type StageBlockConfig,
  type StageHeightScale,
  type StageShape,
  type StageWidthScale,
  type TrussConfig,
  type TrussSpanLength,
  type VenueSurroundingId,
  type WristbandModeId,
} from '../types/stage';
import type { DualConnectionStatus, DualScreenRole } from '../sync/DualScreenPeer';
import { LED_MEDIA_FILE_ACCEPT, formatMediaFileSize } from '../utils/ledMediaHelpers';
import { BuilderLayersPopover } from './BuilderLayersPopover';
import type { BuilderLayerId, LayerFlags } from '../utils/builderProTools';
import type { CustomGlbAsset } from '../stage/customAssets';
import { useCatalogThumbnail } from '../stage/catalogThumbnails';
import { getBlockDimensions } from '../stage/fixtureBuilders';
import {
  computeCategoryCounts,
  filterCatalogItems,
  loadRecentGearTypes,
  pushRecentGearType,
  saveRecentGearTypes,
  type CatalogQuickFilter,
} from '../stage/catalogBrowser';

export interface CatalogFocusRequest {
  seq: number;
  category: 'All' | BuilderCategory;
  subGroup?: string;
  openLibrary?: boolean;
  searchQuery?: string;
}

interface BuilderOverlayProps {
  selectedBlockType: BlockType;
  stageConfig: StageBlockConfig;
  ledConfig: LedWallConfig;
  trussConfig: TrussConfig;
  workLightEnabled: boolean;
  smartSnapEnabled: boolean;
  masterPower: boolean;
  ledMediaState: LedMediaState;
  buildRotX?: number;
  buildRotY: number;
  buildRotZ?: number;
  buildPitchFlip: PitchFlipMode;
  onSetBuildRotation?: (rotX: number, rotY: number, rotZ: number) => void;
  eraserMode: boolean;
  selectMode: boolean;
  selectedCount: number;
  rfxWindowOpen?: boolean;
  onOpenRfxForSelected?: () => void;
  selectedRotation?: { rotX: number; rotY: number; rotZ: number } | null;
  blockCount: number;
  crowdCount: number;
  canUndo: boolean;
  canRedo: boolean;
  statusMessage: string | null;
  onSelectBlockType: (type: BlockType) => void;
  onChangeStageConfig: (patch: Partial<StageBlockConfig>) => void;
  onChangeLedConfig: (patch: Partial<LedWallConfig>) => void;
  onChangeTrussConfig: (patch: Partial<TrussConfig>) => void;
  onToggleWorkLight: () => void;
  onToggleSmartSnap: () => void;
  onUploadLedMedia: (file: File) => void;
  onClearLedMedia?: () => void;
  onRotate45: () => void;
  onCyclePitchFlip: () => void;
  onFillArenaCrowd: () => void;
  onClearCrowd: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleEraser: () => void;
  onToggleSelectMode: () => void;
  onSelectAll: () => void;
  onDeselectAll: () => void;
  onNudgeGroup: (dx: number, dy: number, dz: number) => void;
  onRotateGroup90: () => void;
  onRotateSelectedAxis?: (axis: 'x' | 'y' | 'z', deltaRad: number) => void;
  onSetSelectedRotation?: (rotX: number, rotY: number, rotZ: number) => void;
  onDuplicateGroup: () => void;
  onDeleteSelected: () => void;
  onClearAll: () => void;
  onSaveStage: () => void;
  onLoadStage: () => void;
  onOpenStageSets: () => void;
  floorPreset?: ArenaFloorId;
  builderFloorMode?: 'cad_grid' | 'venue_floor';
  cadOutlinesEnabled?: boolean;
  skyMood?: ArenaSkyMoodId;
  laserOcclusion?: boolean;
  hudHidden?: boolean;
  onToggleBuilderFloorMode?: () => void;
  onToggleCadOutlines?: () => void;
  onApplyStageLabLook?: () => void;
  onChangeFloorPreset?: (floor: ArenaFloorId) => void;
  onChangeSkyMood?: (sky: ArenaSkyMoodId) => void;
  onToggleLaserOcclusion?: () => void;
  onToggleHudHidden?: () => void;
  onFireFireworks?: () => void;
  venueSurrounding?: VenueSurroundingId;
  timeOfDay?: number;
  autoSunsetCycle?: boolean;
  wristbandMode?: WristbandModeId;
  goboPattern?: GoboPatternId;
  waterfallPyroActive?: boolean;
  arenaBalloonsActive?: boolean;
  kineticWaveActive?: boolean;
  projectionMapping?: boolean;
  multiCamAuto?: boolean;
  fpvDroneCam?: boolean;
  spatialAudioEnabled?: boolean;
  shareCopied?: boolean;
  onPatchAtmosphere?: (patch: Partial<ConsoleState>) => void;
  onTriggerStreamers?: () => void;
  onShareStageLink?: () => void;
  cameraBarNode?: React.ReactNode;
  // Pro Builder Ergonomics (Mirror, 3D Gizmo, Layers, GLB/Logo)
  mirrorBuild?: boolean;
  onToggleMirrorBuild?: () => void;
  gizmoEnabled?: boolean;
  onToggleGizmo?: () => void;
  gizmoMode?: 'translate' | 'rotate';
  onChangeGizmoMode?: (mode: 'translate' | 'rotate') => void;
  layerVisibility?: LayerFlags;
  layerLocks?: LayerFlags;
  layerCounts?: Record<BuilderLayerId, number>;
  onToggleLayerVisible?: (id: BuilderLayerId) => void;
  onToggleLayerLock?: (id: BuilderLayerId) => void;
  onShowAllLayers?: () => void;
  customGlbAssets?: CustomGlbAsset[];
  activeGlbId?: string | null;
  onImportGlb?: (file: File) => void;
  onSelectGlbForPlace?: (id: string) => void;
  customLogoName?: string | null;
  onImportLogo?: (file: File) => void;
  onClearLogo?: () => void;
  catalogFocusRequest?: CatalogFocusRequest | null;
  dualRole?: DualScreenRole;
  dualStatus?: DualConnectionStatus;
  dualRoomCode?: string;
  onOpenDualScreen?: () => void;
  onOpenTimeline?: () => void;
  onChangeMode?: (mode: AppMode) => void;
  remotePadActive?: boolean;
}

const CATEGORIES: Array<'All' | BuilderCategory> = [
  'All',
  'Stage & LED',
  'Rigging',
  'Pro Audio',
  'Pro Lasers',
  'Lighting & FX',
  'Control Hubs',
  'Crowd & Barriers',
];

const STAGE_SHAPES: Array<{ id: StageShape; label: string }> = [
  { id: 'cube', label: 'Cube' },
  { id: 'wedge', label: 'Wedge' },
  { id: 'ramp', label: 'Ramp' },
  { id: 'cylinder', label: 'Cyl' },
  { id: 'triangle', label: 'Tri' },
];

const TRUSS_SHORT_LABELS: Record<string, string> = {
  truss_vertical: 'Tower',
  truss_horizontal: 'Span',
  truss_corner: 'Cube',
  truss_arch: 'Arch',
  truss_gable: 'Gable',
  truss_flybar: 'Flybar',
  truss_circle_ring: 'Ring',
  truss_hex_pod: 'Hex Pod',
  truss_curved_wing: 'Wing',
  truss_tri_span: 'Tri F33',
  truss_ladder_bar: 'Ladder',
  truss_t_junction: 'T-Junc',
  truss_cross_4way: '4-Way',
  truss_l_corner_90: '90° L',
  truss_octa_ring: 'Octa',
  truss_diamond_frame: 'Diamond',
  truss_pyramid_roof: 'Pyramid',
  truss_cantilever_arm: 'Boom',
  truss_spiral_tower: 'Spiral',
  truss_semi_arch: 'C-Arc',
  truss_heavy_spine: 'HD 52cm',
  truss_hinge_book: 'Hinge',
  truss_star_hub: 'Star 8',
  truss_dome_rib: 'Dome',
};

const WIDTH_SCALES: StageWidthScale[] = [1, 2, 4];
const HEIGHT_SCALES: StageHeightScale[] = [0.5, 1, 2];
const TRUSS_SPAN_LENGTHS: TrussSpanLength[] = [1, 2, 4];

function getStageShapeIcon(shape: StageShape) {
  switch (shape) {
    case 'cube':
      return <Box className="w-3.5 h-3.5" />;
    case 'wedge':
      return <Waves className="w-3.5 h-3.5" />;
    case 'ramp':
      return <Layers className="w-3.5 h-3.5" />;
    case 'cylinder':
      return <Circle className="w-3.5 h-3.5" />;
    case 'triangle':
      return <Triangle className="w-3.5 h-3.5" />;
  }
}

function getBlockIcon(type: BlockType) {
  switch (type) {
    case 'stage_block':
      return <Box className="w-3.5 h-3.5 text-slate-300" />;
    case 'skull_monument':
      return <Skull className="w-3.5 h-3.5 text-amber-400" />;
    case 'rex_skull':
      return <Skull className="w-3.5 h-3.5 text-amber-200" />;
    case 'dino_horn_arch':
      return <Triangle className="w-3.5 h-3.5 text-amber-400" />;
    case 'kaiju_monster':
      return <Shield className="w-3.5 h-3.5 text-rose-400" />;
    case 'ceremonial_vase':
      return <Flame className="w-3.5 h-3.5 text-orange-400" />;
    case 'kinetic_portal_gate':
      return <Aperture className="w-3.5 h-3.5 text-cyan-300" />;
    case 'mech_guardian':
      return <Cpu className="w-3.5 h-3.5 text-amber-300" />;
    case 'plasma_orb_totem':
      return <Zap className="w-3.5 h-3.5 text-violet-300" />;
    case 'led_wall':
      return <Monitor className="w-3.5 h-3.5 text-indigo-400" />;
    case 'truss_vertical':
      return <Columns3 className="w-3.5 h-3.5 text-slate-100" />;
    case 'truss_horizontal':
      return <Minus className="w-3.5 h-3.5 text-slate-100" />;
    case 'truss_corner':
      return <Box className="w-3.5 h-3.5 text-slate-100" />;
    case 'truss_arch':
      return <Aperture className="w-3.5 h-3.5 text-slate-100" />;
    case 'truss_gable':
      return <Tent className="w-3.5 h-3.5 text-slate-100" />;
    case 'truss_flybar':
      return <CornerUpRight className="w-3.5 h-3.5 text-slate-100" />;
    case 'truss_circle_ring':
      return <Circle className="w-3.5 h-3.5 text-cyan-200" />;
    case 'truss_hex_pod':
      return <Hexagon className="w-3.5 h-3.5 text-sky-200" />;
    case 'truss_curved_wing':
      return <CornerUpRight className="w-3.5 h-3.5 text-amber-200" />;
    case 'chain_hoist':
      return <Anchor className="w-3.5 h-3.5 text-slate-300" />;
    case 'stage_roof':
      return <Tent className="w-3.5 h-3.5 text-slate-200" />;
    case 'line_array':
      return <Radio className="w-3.5 h-3.5 text-emerald-300" />;
    case 'subwoofer':
      return <Speaker className="w-3.5 h-3.5 text-emerald-400" />;
    case 'monitor_wedge':
      return <Volume2 className="w-3.5 h-3.5 text-teal-300" />;
    case 'dj_deck':
      return <Disc3 className="w-3.5 h-3.5 text-purple-400" />;
    case 'ivl_photon':
      return <Hexagon className="w-3.5 h-3.5 text-cyan-300" />;
    case 'kvant_architect':
    case 'kvant_architect_100':
      return <Zap className="w-3.5 h-3.5 text-sky-400" />;
    case 'kvant_spectrum':
      return <Sparkles className="w-3.5 h-3.5 text-cyan-400" />;
    case 'tarm_20':
    case 'las_blitz':
      return <Box className="w-3.5 h-3.5 text-emerald-300" />;
    case 'kvant_logolas':
      return <Type className="w-3.5 h-3.5 text-amber-300" />;
    case 'pl_10000':
    case 'pl_20000':
    case 'pl_30000':
      return <Waves className="w-3.5 h-3.5 text-teal-300" />;
    case 'skywriter_m20':
      return <ScanLine className="w-3.5 h-3.5 text-indigo-300" />;
    case 'beambar_10r':
      return <Columns3 className="w-3.5 h-3.5 text-rose-400" />;
    case 'scorpion_dual':
      return <Aperture className="w-3.5 h-3.5 text-fuchsia-400" />;
    case 'circular_halo_360':
      return <Aperture className="w-3.5 h-3.5 text-cyan-300" />;
    case 'ds_1000rgb':
      return <Activity className="w-3.5 h-3.5 text-lime-300" />;
    case 'beam_mover':
      return <Crosshair className="w-3.5 h-3.5 text-amber-400" />;
    case 'gyro_orb_mover':
      return <Disc3 className="w-3.5 h-3.5 text-cyan-300" />;
    case 'wash_mover':
      return <Lightbulb className="w-3.5 h-3.5 text-sky-300" />;
    case 'blinder':
      return <Sun className="w-3.5 h-3.5 text-orange-300" />;
    case 'cryo_jet':
      return <Snowflake className="w-3.5 h-3.5 text-cyan-200" />;
    case 'aurora_cryo_gantry':
      return <Snowflake className="w-3.5 h-3.5 text-sky-300" />;
    case 'spark_fountain':
      return <Flame className="w-3.5 h-3.5 text-amber-300" />;
    case 'plasma_spark_wheel':
      return <Sparkles className="w-3.5 h-3.5 text-amber-400" />;
    case 'flame_jet':
      return <Flame className="w-3.5 h-3.5 text-orange-500" />;
    case 'flame_cannon':
      return <Flame className="w-3.5 h-3.5 text-red-400" />;
    case 'pyro_mortar_rack':
    case 'pyro_fan_rack':
      return <Sparkles className="w-3.5 h-3.5 text-amber-400" />;
    case 'pyro_mine_box':
    case 'pyro_truss_pod':
      return <Flame className="w-3.5 h-3.5 text-amber-300" />;
    case 'haze_machine':
      return <CloudFog className="w-3.5 h-3.5 text-slate-200" />;
    case 'mojo_barrier':
      return <Shield className="w-3.5 h-3.5 text-slate-200" />;
    case 'crowd_small':
      return <Users className="w-3.5 h-3.5 text-sky-300" />;
    case 'crowd_row':
      return <Users className="w-3.5 h-3.5 text-cyan-300" />;
    case 'crowd_large':
      return <LayoutGrid className="w-3.5 h-3.5 text-indigo-300" />;
    case 'foh_booth':
      return <Tent className="w-3.5 h-3.5 text-amber-300" />;
    default:
      if (isExpandedTrussType(type)) {
        if (type === 'truss_pyramid_roof' || type === 'truss_dome_rib') {
          return <Tent className="w-3.5 h-3.5 text-slate-100" />;
        }
        if (type === 'truss_octa_ring' || type === 'truss_semi_arch') {
          return <Circle className="w-3.5 h-3.5 text-cyan-200" />;
        }
        if (type === 'truss_tri_span' || type === 'truss_diamond_frame') {
          return <Triangle className="w-3.5 h-3.5 text-sky-200" />;
        }
        return <Columns3 className="w-3.5 h-3.5 text-slate-100" />;
      }
      if (isRiggingHardwareType(type)) {
        if (type === 'rig_distro_rack') return <Zap className="w-3.5 h-3.5 text-amber-400" />;
        if (type === 'rig_flight_case') return <Box className="w-3.5 h-3.5 text-orange-400" />;
        if (type === 'rig_concrete_ballast') return <Box className="w-3.5 h-3.5 text-slate-300" />;
        if (type === 'rig_scaff_tower' || type === 'rig_gantry_goal') {
          return <LayoutGrid className="w-3.5 h-3.5 text-yellow-300" />;
        }
        return <Anchor className="w-3.5 h-3.5 text-amber-300" />;
      }
      if (isExpandedScenicType(type)) {
        if (type === 'scenic_water_fountain') return <Waves className="w-3.5 h-3.5 text-sky-300" />;
        if (type === 'scenic_volcanic_pillar') return <Flame className="w-3.5 h-3.5 text-orange-400" />;
        if (type === 'scenic_infinity_mirror') return <Hexagon className="w-3.5 h-3.5 text-fuchsia-300" />;
        if (type === 'scenic_clockwork_rose' || type === 'scenic_kinetic_fan') {
          return <Aperture className="w-3.5 h-3.5 text-amber-300" />;
        }
        return <Landmark className="w-3.5 h-3.5 text-amber-200" />;
      }
      if (isExpandedLedScreenType(type)) {
        return <Monitor className="w-3.5 h-3.5 text-indigo-300" />;
      }
      if (isExpandedStageDeckType(type)) {
        return <Layers className="w-3.5 h-3.5 text-slate-200" />;
      }
      if (isExpandedLightingFxType(type)) {
        if (type === 'mirror_disco_ball') return <Disc3 className="w-3.5 h-3.5 text-slate-100" />;
        if (type === 'confetti_stadium_blower') return <Sparkles className="w-3.5 h-3.5 text-pink-300" />;
        if (type === 'low_fog_chiller') return <CloudFog className="w-3.5 h-3.5 text-cyan-200" />;
        if (type === 'portman_p1_retro' || type === 'retro_sunstrip_8') {
          return <Sun className="w-3.5 h-3.5 text-amber-300" />;
        }
        return <Lightbulb className="w-3.5 h-3.5 text-cyan-300" />;
      }
      if (isProLaserType(type)) {
        if (type.startsWith('lightwave_')) return <Sparkles className="w-3.5 h-3.5 text-amber-300" />;
        if (type.startsWith('rti_')) return <Zap className="w-3.5 h-3.5 text-rose-400" />;
        if (type.startsWith('las_')) return <Aperture className="w-3.5 h-3.5 text-slate-100" />;
        if (type.startsWith('tarm_')) return <Sparkles className="w-3.5 h-3.5 text-emerald-300" />;
        if (type.startsWith('ivl_')) return <Hexagon className="w-3.5 h-3.5 text-fuchsia-300" />;
        if (type.startsWith('lw_')) return <Columns3 className="w-3.5 h-3.5 text-emerald-300" />;
        return <Sparkles className="w-3.5 h-3.5 text-cyan-300" />;
      }
      if (isPixelBarType(type)) {
        return <Columns3 className="w-3.5 h-3.5 text-fuchsia-300" />;
      }
      if (isHybridStrobeType(type)) {
        return <Zap className="w-3.5 h-3.5 text-amber-300" />;
      }
      if (isKineticSystemType(type)) {
        if (type === 'kinetic_winch') {
          return <Anchor className="w-3.5 h-3.5 text-sky-300" />;
        }
        if (type === 'kinetic_truss_tri') {
          return <Triangle className="w-3.5 h-3.5 text-cyan-300" />;
        }
        return <Cpu className="w-3.5 h-3.5 text-emerald-300" />;
      }
      if (isControlSystemType(type)) {
        return <Sliders className="w-3.5 h-3.5 text-violet-300" />;
      }
      return <Box className="w-3.5 h-3.5 text-slate-300" />;
  }
}

interface CatalogThumbBoxProps {
  type: BlockType;
  label: string;
  stageConfig: StageBlockConfig;
  ledConfig: LedWallConfig;
  trussConfig: TrussConfig;
  className?: string;
}

const CatalogThumbBox: React.FC<CatalogThumbBoxProps> = ({
  type,
  label,
  stageConfig,
  ledConfig,
  trussConfig,
  className = '',
}) => {
  const thumbUrl = useCatalogThumbnail(
    type,
    type === 'stage_block' ? stageConfig : undefined,
    type === 'led_wall' ? ledConfig : undefined,
    isTrussType(type) ? trussConfig : undefined
  );
  return (
    <div
      className={`w-full rounded bg-[#f1f5f9] border border-slate-300/85 overflow-hidden flex items-center justify-center relative ${className}`}
    >
      {thumbUrl ? (
        <img
          src={thumbUrl}
          alt={label}
          draggable={false}
          className="w-full h-full object-contain pointer-events-none select-none"
        />
      ) : (
        <div className="opacity-70">{getBlockIcon(type)}</div>
      )}
    </div>
  );
};

interface HoldNudgeBtnProps {
  onStep: () => void;
  title: string;
  className?: string;
  children: React.ReactNode;
}

const HoldNudgeBtn: React.FC<HoldNudgeBtnProps> = ({ onStep, title, className = '', children }) => {
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  const delayTimerRef = useRef<number | null>(null);
  const repeatTimerRef = useRef<number | null>(null);

  const stopHold = () => {
    if (delayTimerRef.current !== null) {
      window.clearTimeout(delayTimerRef.current);
      delayTimerRef.current = null;
    }
    if (repeatTimerRef.current !== null) {
      window.clearInterval(repeatTimerRef.current);
      repeatTimerRef.current = null;
    }
  };

  useEffect(() => stopHold, []);

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    stopHold();
    stepRef.current();
    delayTimerRef.current = window.setTimeout(() => {
      repeatTimerRef.current = window.setInterval(() => {
        stepRef.current();
      }, 95);
    }, 300);
  };

  return (
    <button
      type="button"
      title={title}
      onPointerDown={startHold}
      onPointerUp={stopHold}
      onPointerCancel={stopHold}
      onPointerLeave={stopHold}
      onContextMenu={(e) => e.preventDefault()}
      className={`touch-none select-none cursor-pointer transition-colors ${className}`}
    >
      {children}
    </button>
  );
};

export const BuilderOverlay: React.FC<BuilderOverlayProps> = ({
  selectedBlockType,
  stageConfig,
  ledConfig,
  trussConfig,
  workLightEnabled,
  smartSnapEnabled,
  masterPower,
  ledMediaState,
  buildRotX = 0,
  buildRotY,
  buildRotZ = 0,
  buildPitchFlip,
  onSetBuildRotation,
  eraserMode,
  selectMode,
  selectedCount,
  rfxWindowOpen = false,
  onOpenRfxForSelected,
  selectedRotation = null,
  blockCount,
  crowdCount,
  canUndo,
  canRedo,
  statusMessage,
  onSelectBlockType,
  onChangeStageConfig,
  onChangeLedConfig,
  onChangeTrussConfig,
  onToggleWorkLight,
  onToggleSmartSnap,
  onUploadLedMedia,
  onClearLedMedia,
  onRotate45,
  onCyclePitchFlip,
  onFillArenaCrowd,
  onClearCrowd,
  onUndo,
  onRedo,
  onToggleEraser,
  onToggleSelectMode,
  onSelectAll,
  onDeselectAll,
  onNudgeGroup,
  onRotateGroup90,
  onRotateSelectedAxis,
  onSetSelectedRotation,
  onDuplicateGroup,
  onDeleteSelected,
  onClearAll,
  onSaveStage,
  onLoadStage,
  onOpenStageSets,
  floorPreset = 'arena_marley',
  builderFloorMode = 'cad_grid',
  cadOutlinesEnabled = true,
  skyMood = 'night',
  laserOcclusion = true,
  hudHidden = false,
  onToggleBuilderFloorMode,
  onToggleCadOutlines,
  onApplyStageLabLook,
  onChangeFloorPreset,
  onChangeSkyMood,
  onToggleLaserOcclusion,
  onToggleHudHidden,
  onFireFireworks,
  venueSurrounding = 'none',
  timeOfDay = 1,
  autoSunsetCycle = false,
  wristbandMode = 'off',
  goboPattern = 'none',
  waterfallPyroActive = false,
  arenaBalloonsActive = false,
  kineticWaveActive = false,
  projectionMapping = false,
  multiCamAuto = false,
  fpvDroneCam = false,
  spatialAudioEnabled = false,
  shareCopied = false,
  onPatchAtmosphere,
  onTriggerStreamers,
  onShareStageLink,
  cameraBarNode,
  mirrorBuild = false,
  onToggleMirrorBuild,
  gizmoEnabled = true,
  onToggleGizmo,
  gizmoMode = 'translate',
  onChangeGizmoMode,
  layerVisibility,
  layerLocks,
  layerCounts,
  onToggleLayerVisible,
  onToggleLayerLock,
  onShowAllLayers,
  customGlbAssets = [],
  activeGlbId = null,
  onImportGlb,
  onSelectGlbForPlace,
  customLogoName = null,
  onImportLogo,
  onClearLogo,
  catalogFocusRequest = null,
  dualRole = 'none',
  dualStatus = 'idle',
  dualRoomCode = '',
  onOpenDualScreen,
  onOpenTimeline,
  onChangeMode,
  remotePadActive = false,
}) => {
  const isControllerLinked = dualRole === 'controller' && dualStatus === 'connected';
  const { t } = useI18n();
  const [activeCategory, setActiveCategory] = useState<'All' | BuilderCategory>('All');
  const [activeSubGroup, setActiveSubGroup] = useState<string>('All');
  const [quickFilter, setQuickFilter] = useState<CatalogQuickFilter>('all');
  const [recentGearTypes, setRecentGearTypes] = useState<BlockType[]>(() =>
    loadRecentGearTypes()
  );
  const [libraryExpanded, setLibraryExpanded] = useState<boolean>(false);
  const [toolsOpen, setToolsOpen] = useState<boolean>(false);
  const [catalogOpen, setCatalogOpen] = useState<boolean>(false);
  const [searchOpen, setSearchOpen] = useState<boolean>(false);
  const [rotPopoverOpen, setRotPopoverOpen] = useState<boolean>(false);
  const [venuePopoverOpen, setVenuePopoverOpen] = useState<boolean>(false);
  const [layersPopoverOpen, setLayersPopoverOpen] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const activeFloorMeta = getArenaFloorPreset(floorPreset);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const toolsRootRef = useRef<HTMLDivElement | null>(null);
  const searchRootRef = useRef<HTMLDivElement | null>(null);
  const rotRootRef = useRef<HTMLDivElement | null>(null);
  const toSignedDeg = (rad: number) => {
    let d = Math.round((rad * 180) / Math.PI) % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };
  const degX = toSignedDeg(buildRotX);
  const deg = Math.round(((buildRotY * 180) / Math.PI) % 360);
  const degY = toSignedDeg(buildRotY);
  const degZ = toSignedDeg(buildRotZ);
  const hasCustom3dRot = Math.abs(degX) > 0 || Math.abs(degY) > 0 || Math.abs(degZ) > 0;
  const pitchMeta = getPitchFlipAngles(buildPitchFlip);

  const focusCatalogSearch = () => {
    setSearchOpen(true);
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  };

  useEffect(() => {
    if (!toolsOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape' && !layersPopoverOpen) setToolsOpen(false);
    };
    const onPointerDown = (ev: PointerEvent) => {
      const target = ev.target as HTMLElement | null;
      if (layersPopoverOpen || target?.closest('[role="dialog"]')) return;
      if (toolsRootRef.current && !toolsRootRef.current.contains(target)) {
        setToolsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [toolsOpen, layersPopoverOpen]);

  useEffect(() => {
    if (!searchOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setSearchOpen(false);
    };
    const onPointerDown = (ev: PointerEvent) => {
      if (searchRootRef.current && !searchRootRef.current.contains(ev.target as Node)) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [searchOpen]);

  useEffect(() => {
    if (!rotPopoverOpen) return;
    const onKey = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setRotPopoverOpen(false);
    };
    const onPointerDown = (ev: PointerEvent) => {
      if (rotRootRef.current && !rotRootRef.current.contains(ev.target as Node)) {
        setRotPopoverOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onPointerDown);
    };
  }, [rotPopoverOpen]);

  useEffect(() => {
    if (!catalogFocusRequest) return;
    setCatalogOpen(true);
    setActiveCategory(catalogFocusRequest.category);
    setActiveSubGroup(catalogFocusRequest.subGroup ?? 'All');
    setQuickFilter('all');
    if (catalogFocusRequest.searchQuery !== undefined) {
      setSearchQuery(catalogFocusRequest.searchQuery);
    } else {
      setSearchQuery('');
    }
    if (catalogFocusRequest.openLibrary) {
      setLibraryExpanded(true);
    }
  }, [catalogFocusRequest]);

  useEffect(() => {
    const onSlashFocus = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      focusCatalogSearch();
    };
    window.addEventListener('keydown', onSlashFocus);
    return () => window.removeEventListener('keydown', onSlashFocus);
  }, []);

  const handleChooseCatalogPiece = (type: BlockType) => {
    if (isTrussType(type)) {
      onChangeTrussConfig({ subType: type });
    }
    onSelectBlockType(type);
    setRecentGearTypes((prev) => {
      const next = pushRecentGearType(prev, type);
      saveRecentGearTypes(next);
      return next;
    });
  };

  const handleResetCatalogFilters = () => {
    setSearchQuery('');
    setActiveCategory('All');
    setActiveSubGroup('All');
    setQuickFilter('all');
  };

  const categoryLabels: Record<'All' | BuilderCategory, string> = {
    All: t.catAll,
    'Stage & LED': t.catStageLed,
    Rigging: t.catRigging,
    'Pro Audio': t.catProAudio,
    'Pro Lasers': t.catProLasers,
    'Lighting & FX': t.catLightingFx,
    'Control Hubs': t.catControlHubs,
    'Crowd & Barriers': t.catCrowdBarriers,
  };

  const categoryCounts = React.useMemo(() => computeCategoryCounts(CATALOG_ITEMS), []);

  const subGroupsForCategory = React.useMemo(() => {
    if (activeCategory === 'All') return [];
    const seen = new Set<string>();
    for (const item of CATALOG_ITEMS) {
      if (item.category === activeCategory && item.subGroup) {
        seen.add(item.subGroup);
      }
    }
    return seen.size > 0 ? ['All', ...Array.from(seen)] : [];
  }, [activeCategory]);

  const visibleItems = React.useMemo(
    () =>
      filterCatalogItems({
        activeCategory,
        activeSubGroup,
        searchQuery: libraryExpanded ? searchQuery : '',
        quickFilter,
        recentTypes: recentGearTypes,
      }),
    [activeCategory, activeSubGroup, quickFilter, recentGearTypes, libraryExpanded, searchQuery]
  );

  const standaloneSearchItems = React.useMemo(
    () =>
      filterCatalogItems({
        activeCategory: 'All',
        activeSubGroup: 'All',
        searchQuery,
        quickFilter: searchQuery.trim() ? 'all' : 'essentials',
        recentTypes: recentGearTypes,
      }),
    [searchQuery, recentGearTypes]
  );

  const crowdBarrierItems = CATALOG_ITEMS.filter(
    (item) => item.category === 'Crowd & Barriers'
  );

  const showCrowdSub =
    activeCategory === 'Crowd & Barriers' || isCrowdOrBarrierType(selectedBlockType);
  const showTrussSub =
    isTrussType(selectedBlockType) && activeCategory !== 'Crowd & Barriers';
  const showStageSub =
    selectedBlockType === 'stage_block' && activeCategory !== 'Crowd & Barriers';
  const showLedSub =
    isAnyLedWallType(selectedBlockType) && activeCategory !== 'Crowd & Barriers';

  const showLeftRail =
    catalogOpen &&
    !libraryExpanded &&
    !eraserMode &&
    !selectMode &&
    (showTrussSub || showStageSub || showLedSub || showCrowdSub);

  const handleMediaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadLedMedia(file);
    e.target.value = '';
  };

  if (hudHidden) {
    return (
      <div className="pointer-events-none absolute inset-0 z-20 p-2 pt-[calc(env(safe-area-inset-top,0px)+8px)] safe-area-x flex items-start gap-1.5">
        <button
          type="button"
          onClick={onToggleHudHidden}
          aria-label="Show Builder HUD (H)"
          title="Restore Builder HUD (shortcut: H)"
          className="pointer-events-auto flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-white/95 hover:bg-sky-50 border border-slate-200 hover:border-sky-300 text-[11px] font-display font-bold text-slate-800 cursor-pointer shadow-lg"
        >
          <Eye className="w-3.5 h-3.5 text-sky-600" />
          <span>Show HUD (H)</span>
        </button>
        {masterPower && onFireFireworks && (
          <button
            type="button"
            onClick={onFireFireworks}
            aria-label="Fire Aerial Fireworks (F)"
            title="Launch Aerial Fireworks Volley (shortcut: F)"
            className="pointer-events-auto flex items-center gap-1.5 px-2.5 h-8 rounded-md bg-white/95 hover:bg-fuchsia-50 border border-fuchsia-300 text-[11px] font-display font-bold text-fuchsia-800 cursor-pointer shadow-lg"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>Fireworks (F)</span>
          </button>
        )}
      </div>
    );
  }

  return (
    <>
      <input
        ref={mediaInputRef}
        type="file"
        accept={LED_MEDIA_FILE_ACCEPT}
        onChange={handleMediaChange}
        className="hidden"
      />

      {/* TOP-LEFT ICON RAIL SLOT 3 (directly below 📷 & ⚙️): 🛠️ Builder Tools + White Popout Menu */}
      <div ref={toolsRootRef} className="fixed top-[calc(env(safe-area-inset-top,0px)+96px)] left-[max(8px,env(safe-area-inset-left,0px))] z-30 inline-flex items-center">
        <button
          type="button"
          data-testid="builder-tools-toggle"
          data-block-count={blockCount}
          onClick={() => {
            setToolsOpen((v) => {
              const next = !v;
              if (!next) {
                setVenuePopoverOpen(false);
                setLayersPopoverOpen(false);
              }
              return next;
            });
          }}
          aria-expanded={toolsOpen}
          aria-haspopup="menu"
          aria-label="Builder Tools & Stage Sets"
          title="Builder Tools & Stage Sets"
          className={`pointer-events-auto w-9 h-9 rounded-xl border flex items-center justify-center cursor-pointer transition-all shadow-[0_8px_24px_rgba(15,23,42,0.16)] ${
            toolsOpen
              ? 'bg-white border-sky-400 text-slate-900 shadow-[0_10px_28px_rgba(15,23,42,0.22)]'
              : 'bg-white/95 hover:bg-white text-slate-800 border-slate-200 hover:border-slate-300'
          }`}
        >
          <span aria-hidden="true" className="text-[15px] leading-none">
            🛠️
          </span>
        </button>

        {toolsOpen && (
          <div
            role="menu"
            aria-label="Builder Action Bar"
            className="pointer-events-auto absolute left-full top-0 ml-2 w-[min(calc(100vw-60px),300px)] max-h-[76dvh] overflow-y-auto console-scroll rounded-xl bg-white text-slate-900 border border-slate-200 shadow-[0_18px_46px_rgba(15,23,42,0.24),0_2px_8px_rgba(15,23,42,0.08)] p-2 flex flex-col gap-2 z-50"
          >
            {/* Phone Link (iPhone Display ↔ Controller) + Stage Templates + Save / Load */}
            <div className="flex flex-col gap-1">
              {onOpenDualScreen && (
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    onOpenDualScreen();
                  }}
                  className={`w-full flex items-center justify-between px-2.5 h-8 rounded-lg border text-[11.5px] font-semibold cursor-pointer transition-colors ${
                    isControllerLinked
                      ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900'
                      : 'bg-indigo-50 hover:bg-indigo-100 border-indigo-200 text-indigo-900'
                  }`}
                  title="Link iPhone Stage Display with Huawei Builder Controller"
                >
                  <span className="flex items-center gap-1.5">
                    <Smartphone
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isControllerLinked ? 'text-emerald-600' : 'text-indigo-600'
                      }`}
                    />
                    <span>{isControllerLinked ? 'Phone Linked Live' : 'Link Phones (Builder)'}</span>
                  </span>
                  <span className="text-[10px] font-mono-tabular font-bold">
                    {isControllerLinked ? `ROOM ${dualRoomCode}` : '2 Devices'}
                  </span>
                </button>
              )}
              {onOpenTimeline && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="builder-menu-open-timeline-btn"
                  onClick={() => {
                    setToolsOpen(false);
                    onOpenTimeline();
                  }}
                  className="w-full flex items-center justify-between px-2.5 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-cyan-500/45 text-[11.5px] font-semibold text-cyan-200 cursor-pointer transition-colors"
                  title="Open full-screen Timecode Timeline without leaving Build Mode"
                >
                  <span className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                    <span>Timecode Timeline</span>
                  </span>
                  <span className="text-[10px] font-mono-tabular font-bold text-cyan-400">TC</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setToolsOpen(false);
                  onOpenStageSets();
                }}
                className="w-full flex items-center justify-between px-2.5 h-8 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[11.5px] font-semibold text-sky-900 cursor-pointer transition-colors"
                title="Empty Arena, Saved Projects & Custom JSON Files"
              >
                <span className="flex items-center gap-1.5">
                  <Landmark className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{t.stageSetsBtn}</span>
                </span>
                <span className="text-[10px] font-medium text-sky-700">JSON</span>
              </button>

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    onSaveStage();
                  }}
                  aria-label={t.save}
                  className="flex items-center justify-center gap-1.5 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11.5px] font-medium text-slate-800 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span>{t.save}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setToolsOpen(false);
                    onLoadStage();
                  }}
                  aria-label={t.load}
                  className="flex items-center justify-center gap-1.5 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11.5px] font-medium text-slate-800 cursor-pointer"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <span>{t.load}</span>
                </button>
              </div>
            </div>

            {/* Placement & Orientation */}
            <div className="pt-1.5 border-t border-slate-100 flex flex-col gap-1">
              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Placement
              </span>
              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={onRotate45}
                  className="flex items-center justify-between px-2 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-800 cursor-pointer"
                  title="Rotate placement horizontally in 45° steps"
                >
                  <span className="flex items-center gap-1.5">
                    <RotateCw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>{t.yawBtn}</span>
                  </span>
                  <span className="font-mono-tabular text-sky-700 font-semibold">{deg}°</span>
                </button>

                <button
                  type="button"
                  onClick={onCyclePitchFlip}
                  className={`flex items-center justify-between px-2 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    buildPitchFlip !== 'upright'
                      ? 'bg-fuchsia-50 border-fuchsia-300 text-fuchsia-900'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                  }`}
                  title={pitchMeta.title}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <ArrowUpDown className="w-3.5 h-3.5 text-fuchsia-600 shrink-0" />
                    <span className="truncate">{t.pitchFlipBtn}</span>
                  </span>
                  <span className="font-mono-tabular text-fuchsia-700 font-semibold shrink-0">
                    {pitchMeta.shortLabel}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleSmartSnap}
                  className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    smartSnapEnabled
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  }`}
                  title="Magnetic End-Point Snap"
                >
                  <Magnet
                    className={`w-3.5 h-3.5 shrink-0 ${
                      smartSnapEnabled ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span>{smartSnapEnabled ? t.snapOn : t.snapOff}</span>
                </button>

                {onToggleMirrorBuild && (
                  <button
                    type="button"
                    onClick={onToggleMirrorBuild}
                    aria-pressed={mirrorBuild}
                    title="Mirror Build L↔R Symmetry (shortcut: M)"
                    className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      mirrorBuild
                        ? 'bg-sky-50 border-sky-300 text-sky-900'
                        : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                    }`}
                  >
                    <FlipHorizontal2
                      className={`w-3.5 h-3.5 shrink-0 ${
                        mirrorBuild ? 'text-sky-600' : 'text-slate-400'
                      }`}
                    />
                    <span>Mirror L↔R</span>
                  </button>
                )}
              </div>

              {onSetBuildRotation && (
                <div className="mt-1 p-1.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="font-semibold text-slate-600">Smooth 3D Angle (X / Y / Z)</span>
                    <button
                      type="button"
                      onClick={() => onSetBuildRotation(0, 0, 0)}
                      className="text-[9.5px] font-semibold text-sky-700 hover:underline cursor-pointer"
                    >
                      Reset 0°
                    </button>
                  </div>
                  {(
                    [
                      { key: 'X', label: 'Pitch X', val: degX, radX: (d: number) => (d * Math.PI) / 180, color: 'accent-rose-600 text-rose-700' },
                      { key: 'Y', label: 'Yaw Y', val: degY, radX: (d: number) => (d * Math.PI) / 180, color: 'accent-sky-600 text-sky-700' },
                      { key: 'Z', label: 'Roll Z', val: degZ, radX: (d: number) => (d * Math.PI) / 180, color: 'accent-emerald-600 text-emerald-700' },
                    ] as const
                  ).map((ax) => (
                    <div key={ax.key} className="flex items-center gap-1.5">
                      <span className={`w-11 text-[9.5px] font-semibold ${ax.color.split(' ')[1]}`}>
                        {ax.label}
                      </span>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={ax.val}
                        onChange={(e) => {
                          const rad = ax.radX(Number(e.target.value));
                          onSetBuildRotation(
                            ax.key === 'X' ? rad : buildRotX,
                            ax.key === 'Y' ? rad : buildRotY,
                            ax.key === 'Z' ? rad : buildRotZ
                          );
                        }}
                        aria-label={`Placement ${ax.label}`}
                        className={`flex-1 h-1.5 cursor-pointer ${ax.color.split(' ')[0]}`}
                      />
                      <span className="w-8 text-right font-mono-tabular text-[9.5px] font-bold text-slate-700">
                        {ax.val}°
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Edit, Selection & Cleanup */}
            <div className="pt-1.5 border-t border-slate-100 flex flex-col gap-1">
              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Edit &amp; Select
              </span>
              <div className="grid grid-cols-3 gap-1">
                <button
                  type="button"
                  onClick={onUndo}
                  disabled={!canUndo}
                  aria-label={t.undoBtn}
                  className="flex items-center justify-center gap-1 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-[11px] font-medium text-slate-800 cursor-pointer"
                  title={`${t.undoBtn} (Ctrl+Z)`}
                >
                  <Undo2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{t.undoBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={onRedo}
                  disabled={!canRedo}
                  aria-label={t.redoBtn}
                  className="flex items-center justify-center gap-1 h-8 rounded-lg bg-slate-50 hover:bg-slate-100 disabled:opacity-40 border border-slate-200 text-[11px] font-medium text-slate-800 cursor-pointer"
                  title={`${t.redoBtn} (Ctrl+Y)`}
                >
                  <Redo2 className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                  <span>{t.redoBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={onClearAll}
                  disabled={blockCount === 0}
                  aria-label={t.clearBtn}
                  className="flex items-center justify-center gap-1 h-8 rounded-lg bg-slate-50 hover:bg-rose-50 disabled:opacity-40 border border-slate-200 hover:border-rose-200 text-[11px] font-medium text-slate-800 hover:text-rose-700 cursor-pointer"
                  title={t.clearBtn}
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                  <span>{t.clearBtn}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1">
                <button
                  type="button"
                  onClick={onToggleEraser}
                  className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                    eraserMode
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-rose-50'
                  }`}
                  title={t.eraseBtn}
                >
                  <Eraser className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.eraseBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleSelectMode}
                  className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                    selectMode
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-sky-50'
                  }`}
                  title={t.selectBtn}
                >
                  <CheckSquare className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.selectBtn}</span>
                </button>
              </div>
            </div>

            {/* Environment, Layers & Scene */}
            <div className="pt-1.5 border-t border-slate-100 flex flex-col gap-1">
              <span className="px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Scene &amp; Rig
              </span>

              {layerVisibility &&
                layerLocks &&
                layerCounts &&
                onToggleLayerVisible &&
                onToggleLayerLock &&
                onShowAllLayers &&
                onToggleMirrorBuild &&
                onToggleGizmo &&
                onImportGlb &&
                onSelectGlbForPlace &&
                onImportLogo &&
                onClearLogo && (
                  <BuilderLayersPopover
                    open={layersPopoverOpen}
                    onToggleOpen={() => {
                      setLayersPopoverOpen((v) => {
                        const next = !v;
                        if (next) setVenuePopoverOpen(false);
                        return next;
                      });
                    }}
                    mirrorBuild={mirrorBuild}
                    onToggleMirrorBuild={onToggleMirrorBuild}
                    gizmoEnabled={gizmoEnabled}
                    onToggleGizmo={onToggleGizmo}
                    layerVisibility={layerVisibility}
                    layerLocks={layerLocks}
                    layerCounts={layerCounts}
                    onToggleLayerVisible={onToggleLayerVisible}
                    onToggleLayerLock={onToggleLayerLock}
                    onShowAllLayers={onShowAllLayers}
                    customGlbAssets={customGlbAssets}
                    activeGlbId={activeGlbId}
                    onImportGlb={onImportGlb}
                    onSelectGlbForPlace={onSelectGlbForPlace}
                    customLogoName={customLogoName}
                    onImportLogo={onImportLogo}
                    onClearLogo={onClearLogo}
                  />
                )}

              <div className="grid grid-cols-2 gap-1">
                {onToggleBuilderFloorMode && (
                  <button
                    type="button"
                    onClick={onToggleBuilderFloorMode}
                    aria-pressed={builderFloorMode === 'venue_floor'}
                    aria-label="Builder Floor Mode"
                    title="Toggle between CAD Grid and Textured Floor"
                    className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      builderFloorMode === 'venue_floor'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                    <span>{builderFloorMode === 'venue_floor' ? 'Floor On' : 'Floor'}</span>
                  </button>
                )}

                {onChangeFloorPreset && (
                  <button
                    type="button"
                    onClick={() => {
                      setLayersPopoverOpen(false);
                      setToolsOpen(false);
                      setVenuePopoverOpen((v) => !v);
                    }}
                    aria-expanded={venuePopoverOpen}
                    aria-label="Arena Floor & Sky Picker"
                    title="Choose Arena Floor Surface & Sky Mood"
                    className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      venuePopoverOpen
                        ? 'bg-sky-50 border-sky-300 text-sky-900'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-[3px] border border-slate-300 shrink-0"
                      style={{ background: activeFloorMeta.swatch }}
                    />
                    <span className="truncate">{activeFloorMeta.shortLabel}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleWorkLight}
                  aria-label={t.workLightBtn}
                  className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    masterPower
                      ? 'bg-slate-50 border-slate-200 text-slate-400'
                      : workLightEnabled
                      ? 'bg-amber-50 border-amber-300 text-amber-900'
                      : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                  }`}
                  title={t.workLightBtn}
                >
                  <Lightbulb
                    className={`w-3.5 h-3.5 shrink-0 ${
                      workLightEnabled && !masterPower ? 'text-amber-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{t.workLightBtn}</span>
                </button>

                {onToggleLaserOcclusion && (
                  <button
                    type="button"
                    onClick={onToggleLaserOcclusion}
                    aria-pressed={laserOcclusion}
                    aria-label="Laser Solid Stop Occlusion"
                    title="Real-time 3D Laser Occlusion"
                    className={`flex items-center justify-center gap-1.5 h-8 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                      laserOcclusion
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <Shield
                      className={`w-3.5 h-3.5 shrink-0 ${
                        laserOcclusion ? 'text-emerald-600' : 'text-slate-400'
                      }`}
                    />
                    <span>Solid Stop</span>
                  </button>
                )}
              </div>

              {onToggleHudHidden && (
                <button
                  type="button"
                  onClick={() => {
                    setToolsOpen(false);
                    onToggleHudHidden();
                  }}
                  aria-label="Hide Builder HUD (H)"
                  title="Zen View — Hide Builder HUD (shortcut: H)"
                  className="w-full flex items-center justify-center gap-1.5 h-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[11px] font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5 shrink-0" />
                  <span>Hide HUD (H)</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* TOP-LEFT ICON RAIL SLOT 4: Direct Phone Link Icon (iPhone Display ↔ Controller) */}
      {onOpenDualScreen && (
        <button
          type="button"
          data-testid="builder-phone-link-btn"
          onClick={onOpenDualScreen}
          aria-label={
            isControllerLinked
              ? `Phones Linked Live (Room ${dualRoomCode})`
              : 'Link Phones — iPhone Stage Display & Controller'
          }
          title={
            isControllerLinked
              ? `Linked Live to Display (${dualRoomCode}) — Tap to manage`
              : 'Link Phones — Turn iPhone into 3D Display while building here'
          }
          className={`pointer-events-auto fixed top-[calc(env(safe-area-inset-top,0px)+140px)] left-[max(8px,env(safe-area-inset-left,0px))] z-30 h-9 rounded-xl border flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-[0_8px_24px_rgba(15,23,42,0.16)] ${
            isControllerLinked
              ? 'px-2 bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white'
              : 'w-9 bg-white/95 hover:bg-white text-indigo-700 border-slate-200 hover:border-indigo-300'
          }`}
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          {isControllerLinked && (
            <span className="text-[10px] font-mono-tabular font-extrabold tracking-wide">
              {dualRoomCode}
            </span>
          )}
        </button>
      )}
      {/* TOP-LEFT ICON RAIL SLOT 5: Direct Timecode Timeline Icon (always visible in Build Mode) */}
      {onOpenTimeline && (
        <button
          type="button"
          data-testid="builder-open-timeline-btn"
          onClick={onOpenTimeline}
          aria-label="Open Timecode Timeline"
          title="Open Timecode Timeline directly from Build Mode"
          className="pointer-events-auto fixed top-[calc(env(safe-area-inset-top,0px)+184px)] left-[max(8px,env(safe-area-inset-left,0px))] z-30 w-9 h-9 rounded-xl border border-cyan-500/50 bg-[#11151d] hover:bg-[#19202d] text-cyan-300 hover:text-cyan-200 flex items-center justify-center cursor-pointer transition-all shadow-[0_8px_24px_rgba(15,23,42,0.28)]"
        >
          <Clock className="w-4 h-4 shrink-0" />
        </button>
      )}
      {onChangeMode && isControllerLinked && (
        <button
          type="button"
          data-testid="builder-quick-live-btn"
          onClick={() => onChangeMode('console')}
          aria-label="Switch Controller to Live Console"
          title="Switch Controller to Live Show Console (keeps iPhone Display linked)"
          className={`pointer-events-auto fixed left-[max(8px,env(safe-area-inset-left,0px))] z-30 h-9 px-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 flex items-center justify-center gap-1 cursor-pointer shadow-[0_8px_24px_rgba(15,23,42,0.16)] ${
            onOpenTimeline
              ? 'top-[calc(env(safe-area-inset-top,0px)+228px)]'
              : 'top-[calc(env(safe-area-inset-top,0px)+184px)]'
          }`}
        >
          <Wifi className="w-3.5 h-3.5 text-amber-600 shrink-0" />
          <span className="text-[10px] font-display font-bold">LIVE</span>
        </button>
      )}

      {/* Responsive Full-Viewport Builder HUD Shell (Flexbox bounded inside <main>, zero page scroll) */}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-2 pt-[calc(env(safe-area-inset-top,0px)+8px)] gap-1 overflow-hidden safe-area-x">
        {/* TOP SECTION: Status Strip (offset right of 📷/⚙️/🛠️ rail) + Venue Popover */}
        <div className="flex flex-col gap-1.5 min-w-0 shrink-0 pl-12">
          {cameraBarNode && (
            <div className="pointer-events-auto self-end">{cameraBarNode}</div>
          )}

          {/* Arena Floor (10 Realistic Surfaces) & Sky Atmosphere (5 Moods) White Computer Popover */}
          {venuePopoverOpen && onChangeFloorPreset && (
            <div
              role="dialog"
              aria-label="Arena Floor and Sky Selector"
              className="pointer-events-auto fixed left-13 right-2 sm:left-14 sm:right-auto top-[88px] z-50 sm:w-[460px] max-h-[74dvh] overflow-y-auto console-scroll bg-white text-slate-900 border border-slate-200 rounded-xl p-3 shadow-[0_18px_46px_rgba(15,23,42,0.24)] flex flex-col gap-2.5"
            >
              <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-slate-100">
                <div className="flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-600" />
                  <span className="font-display text-xs font-bold tracking-wider uppercase text-slate-900">
                    Venue Floor &amp; Sky Atmosphere
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setVenuePopoverOpen(false)}
                  aria-label="Close Venue Selector"
                  className="p-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {onToggleBuilderFloorMode && (
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-lg p-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (builderFloorMode !== 'cad_grid') onToggleBuilderFloorMode();
                    }}
                    aria-pressed={builderFloorMode === 'cad_grid'}
                    className={`flex-1 py-1 px-2 rounded-md text-[10.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                      builderFloorMode === 'cad_grid'
                        ? 'bg-white border border-sky-400 text-sky-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    CAD Studio Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (builderFloorMode !== 'venue_floor') onToggleBuilderFloorMode();
                    }}
                    aria-pressed={builderFloorMode === 'venue_floor'}
                    className={`flex-1 py-1 px-2 rounded-md text-[10.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                      builderFloorMode === 'venue_floor'
                        ? 'bg-white border border-amber-400 text-amber-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Textured Floor Mode
                  </button>
                  {onToggleCadOutlines && (
                    <button
                      type="button"
                      onClick={onToggleCadOutlines}
                      aria-pressed={cadOutlinesEnabled}
                      className={`py-1 px-2 rounded-md text-[10.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        cadOutlinesEnabled
                          ? 'bg-slate-900 border border-slate-900 text-white shadow-xs'
                          : 'bg-white border border-slate-300 text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {cadOutlinesEnabled ? 'CAD Edges On' : 'CAD Edges Off'}
                    </button>
                  )}
                  {onApplyStageLabLook && (
                    <button
                      type="button"
                      onClick={onApplyStageLabLook}
                      aria-pressed={
                        skyMood === 'stage_lab_sunset' &&
                        floorPreset === 'parking_tarmac' &&
                        builderFloorMode === 'venue_floor'
                      }
                      className={`py-1 px-2.5 rounded-md text-[10.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                        skyMood === 'stage_lab_sunset' &&
                        floorPreset === 'parking_tarmac' &&
                        builderFloorMode === 'venue_floor'
                          ? 'bg-orange-600 border border-orange-700 text-white shadow-xs'
                          : 'bg-orange-50 border border-orange-300 text-orange-900 hover:bg-orange-100'
                      }`}
                    >
                      Stage Lab Look
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                {ARENA_FLOOR_PRESETS.map((preset) => {
                  const active = preset.id === floorPreset;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeFloorPreset(preset.id)}
                      aria-pressed={active}
                      title={preset.description}
                      className={`p-1.5 rounded-lg border text-left cursor-pointer transition-colors flex flex-col gap-1 ${
                        active
                          ? 'bg-sky-50 border-sky-400 text-sky-950 font-semibold'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      <span
                        className="w-full h-5 rounded border border-slate-300 block"
                        style={{ background: preset.swatch }}
                      />
                      <span className="text-[10px] font-display font-bold leading-tight truncate">
                        {preset.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {onChangeSkyMood && (
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-100">
                  <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-slate-500">
                    Sky Atmosphere
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ARENA_SKY_MOODS.map((mood) => {
                      const active = mood.id === skyMood;
                      return (
                        <button
                          key={mood.id}
                          type="button"
                          onClick={() => onChangeSkyMood(mood.id)}
                          aria-pressed={active}
                          className={`px-2.5 py-1.5 rounded-lg border cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                            active
                              ? 'bg-violet-50 border-violet-400 text-violet-950 font-semibold'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-sm border border-slate-300 shrink-0"
                            style={{ background: mood.swatch }}
                          />
                          <span className="text-[9.5px] font-semibold truncate">{mood.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {onPatchAtmosphere && (
                <>
                  {/* Surrounding Venue Shells */}
                  <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-100">
                    <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-slate-500">
                      Venue Surroundings
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {VENUE_SURROUNDINGS.map((v) => {
                        const active = v.id === venueSurrounding;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => onPatchAtmosphere({ venueSurrounding: v.id })}
                            aria-pressed={active}
                            className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                              active
                                ? 'bg-sky-50 border-sky-400 text-sky-900'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {v.shortLabel}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Dynamic Day -> Sunset -> Night Cycle */}
                  <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-slate-500">
                        Day / Sunset / Night Cycle
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-tabular text-[10px] text-amber-700 font-semibold">
                          {autoSunsetCycle
                            ? 'AUTO'
                            : timeOfDay < 0.25
                              ? 'Day'
                              : timeOfDay < 0.58
                                ? 'Golden Hour'
                                : timeOfDay < 0.85
                                  ? 'Dusk'
                                  : 'Night'}
                        </span>
                        <button
                          type="button"
                          onClick={() => onPatchAtmosphere({ autoSunsetCycle: !autoSunsetCycle })}
                          aria-pressed={autoSunsetCycle}
                          className={`px-2 py-0.5 rounded border text-[9.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                            autoSunsetCycle
                              ? 'bg-amber-500 border-amber-500 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          Auto Sunset
                        </button>
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Time of Day Sunset Cycle"
                      min={0}
                      max={1}
                      step={0.02}
                      value={timeOfDay}
                      onChange={(e) =>
                        onPatchAtmosphere({
                          timeOfDay: Number(e.target.value),
                          autoSunsetCycle: false,
                        })
                      }
                      className="w-full h-1.5 accent-amber-500 cursor-pointer"
                    />
                  </div>

                  {/* Stadium LED Wristbands & Gobo Floor Projections */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1.5 border-t border-slate-100">
                    <div className="flex flex-col gap-1">
                      <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-slate-500">
                        LED Wristbands (1,200)
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {WRISTBAND_MODES.map((m) => {
                          const active = m.id === wristbandMode;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => onPatchAtmosphere({ wristbandMode: m.id })}
                              aria-pressed={active}
                              className={`px-2 py-1 rounded border text-[9.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                                active
                                  ? 'bg-pink-50 border-pink-400 text-pink-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {m.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-slate-500">
                        Floor Gobo Projection
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {GOBO_PATTERNS.map((g) => {
                          const active = g.id === goboPattern;
                          return (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => onPatchAtmosphere({ goboPattern: g.id })}
                              aria-pressed={active}
                              className={`px-2 py-1 rounded border text-[9.5px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                                active
                                  ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {g.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Special Arena FX, Kinetic Automation, Multi-Cam & Share Link */}
                  <div className="flex flex-col gap-1.5 pt-1.5 border-t border-slate-100">
                    <span className="text-[9.5px] font-display font-bold uppercase tracking-wider text-slate-500">
                      Show FX &amp; Broadcast Tools
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        aria-pressed={waterfallPyroActive}
                        onClick={() => onPatchAtmosphere({ waterfallPyroActive: !waterfallPyroActive })}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          waterfallPyroActive
                            ? 'bg-amber-500 border-amber-500 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Waterfall Pyro
                      </button>
                      {onTriggerStreamers && (
                        <button
                          type="button"
                          onClick={onTriggerStreamers}
                          className="px-2.5 py-1 rounded-lg border bg-fuchsia-50 border-fuchsia-300 text-fuchsia-900 hover:bg-fuchsia-100 text-[10px] font-display font-bold cursor-pointer whitespace-nowrap"
                        >
                          Launch Streamers
                        </button>
                      )}
                      <button
                        type="button"
                        aria-pressed={arenaBalloonsActive}
                        onClick={() => onPatchAtmosphere({ arenaBalloonsActive: !arenaBalloonsActive })}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          arenaBalloonsActive
                            ? 'bg-sky-600 border-sky-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Arena Balloons
                      </button>
                      <button
                        type="button"
                        aria-pressed={kineticWaveActive}
                        onClick={() => onPatchAtmosphere({ kineticWaveActive: !kineticWaveActive })}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          kineticWaveActive
                            ? 'bg-cyan-600 border-cyan-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Kinetic Wave
                      </button>
                      <button
                        type="button"
                        aria-pressed={projectionMapping}
                        onClick={() => onPatchAtmosphere({ projectionMapping: !projectionMapping })}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          projectionMapping
                            ? 'bg-violet-600 border-violet-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        3D Mapping
                      </button>
                      <button
                        type="button"
                        aria-pressed={multiCamAuto}
                        onClick={() =>
                          onPatchAtmosphere({
                            multiCamAuto: !multiCamAuto,
                            fpvDroneCam: false,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          multiCamAuto
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        Multi-Cam Auto
                      </button>
                      <button
                        type="button"
                        aria-pressed={fpvDroneCam}
                        onClick={() =>
                          onPatchAtmosphere({
                            fpvDroneCam: !fpvDroneCam,
                            multiCamAuto: false,
                            cinemaOrbit: false,
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          fpvDroneCam
                            ? 'bg-rose-600 border-rose-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        FPV Drone
                      </button>
                      <button
                        type="button"
                        aria-pressed={spatialAudioEnabled}
                        onClick={() => onPatchAtmosphere({ spatialAudioEnabled: !spatialAudioEnabled })}
                        className={`px-2.5 py-1 rounded-lg border text-[10px] font-display font-bold cursor-pointer whitespace-nowrap ${
                          spatialAudioEnabled
                            ? 'bg-teal-600 border-teal-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        3D Audio
                      </button>
                      {onShareStageLink && (
                        <button
                          type="button"
                          onClick={onShareStageLink}
                          className="px-2.5 py-1 rounded-lg border bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800 text-[10px] font-display font-bold cursor-pointer whitespace-nowrap"
                        >
                          {shareCopied ? 'Link Copied!' : 'Share Stage Link'}
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Compact Status / Select Helper Strip (suppressed when RemoteBuilderPad renders unified header) */}
          {!remotePadActive && (toolsOpen || selectMode || eraserMode || statusMessage) && (
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              {selectMode && (
                <div className="pointer-events-auto flex items-center gap-1 p-0.5 rounded-md bg-white/95 border border-slate-200 shadow-md">
                  <button
                    type="button"
                    onClick={onSelectAll}
                    disabled={blockCount === 0}
                    className="px-2 py-0.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-35 text-[10px] font-semibold text-white cursor-pointer whitespace-nowrap"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={onDeselectAll}
                    disabled={selectedCount === 0}
                    className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-35 border border-slate-200 text-[10px] font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                  >
                    Deselect
                  </button>
                  {onOpenRfxForSelected && selectedCount > 0 && (
                    <button
                      type="button"
                      data-testid="builder-select-rfx-btn"
                      onClick={onOpenRfxForSelected}
                      aria-pressed={rfxWindowOpen}
                      title="Edit FX / Laser Patterns for selected fixtures"
                      className={`px-2 py-0.5 rounded border text-[10px] font-display font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                        rfxWindowOpen
                          ? 'bg-violet-600 border-violet-700 text-white'
                          : 'bg-violet-50 hover:bg-violet-100 border-violet-300 text-violet-900'
                      }`}
                    >
                      <Sliders className="w-3 h-3 shrink-0" />
                      <span>RFX ({selectedCount})</span>
                    </button>
                  )}
                </div>
              )}

              <div className="px-2 py-0.5 rounded-md bg-white/95 border border-slate-200 text-[10px] text-slate-700 font-mono-tabular whitespace-nowrap shadow-sm">
                {statusMessage
                  ? statusMessage
                  : eraserMode
                  ? t.eraseBtn
                  : selectMode
                  ? `${selectedCount} · ${t.selectBtn}`
                  : `${blockCount} ${t.items} · ${t.tapToPlace}`}
              </div>

              {masterPower && onFireFireworks && (
                <button
                  type="button"
                  onClick={onFireFireworks}
                  aria-label="Fire Aerial Fireworks (F)"
                  title="Launch Aerial Fireworks Volley from placed Mortar Racks & Mine Pods (shortcut: F)"
                  className="pointer-events-auto flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 hover:bg-fuchsia-50 border border-fuchsia-300 text-[10px] font-display font-bold text-fuchsia-800 cursor-pointer whitespace-nowrap shadow-sm transition-colors"
                >
                  <Sparkles className="w-3 h-3 text-amber-500" />
                  <span>Fireworks</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* MIDDLE SECTION: Compact Left Rail (below 📷/⚙️/🛠️/📱/📡) + Unobstructed Canvas Center + Optional Right Move Pad */}
        <div className="flex-1 min-h-0 flex items-center justify-between gap-1.5 overflow-hidden">
          {showLeftRail ? (
            <aside
              aria-label="Fixture Sub-Options"
              className={`pointer-events-auto ${
                isControllerLinked
                  ? 'mt-[216px] max-h-[calc(100%-220px)]'
                  : onOpenDualScreen
                  ? 'mt-[172px] max-h-[calc(100%-176px)]'
                  : 'mt-[126px] max-h-[calc(100%-130px)]'
              } ${showTrussSub ? 'w-14 sm:w-28' : 'w-12 sm:w-16'} overflow-y-auto bg-white/95 text-slate-900 border border-slate-200 rounded-xl p-1 flex flex-col items-stretch gap-0.5 shadow-xl no-scrollbar shrink-0`}
            >
          {/* Truss Sub-Options */}
          {showTrussSub && (
            <>
              <div className="text-[9px] font-bold tracking-wider uppercase text-sky-700 text-center py-0.5">
                Truss ({TRUSS_SUBMENU_ITEMS.length})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-0.5">
                {TRUSS_SUBMENU_ITEMS.map((opt) => {
                  const active = selectedBlockType === opt.type;
                  return (
                    <button
                      key={opt.type}
                      type="button"
                      onClick={() => {
                        onChangeTrussConfig({ subType: opt.type });
                        onSelectBlockType(opt.type);
                      }}
                      title={opt.description}
                      className={`flex flex-col items-center justify-center gap-0.5 py-1 px-0.5 rounded-lg border text-center cursor-pointer transition-colors ${
                        active
                          ? 'bg-sky-600 border-sky-700 text-white shadow-xs'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                      }`}
                    >
                      {getBlockIcon(opt.type)}
                      <span className="text-[7.5px] font-semibold leading-tight truncate max-w-full">
                        {TRUSS_SHORT_LABELS[opt.type] ?? opt.shortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>

              {selectedBlockType === 'truss_horizontal' && (
                <>
                  <div className="h-px bg-slate-200 my-0.5" />
                  <div className="text-[8px] font-bold uppercase text-slate-500 text-center">
                    Span
                  </div>
                  <div className="grid grid-cols-3 gap-0.5">
                    {TRUSS_SPAN_LENGTHS.map((len) => (
                      <button
                        key={len}
                        type="button"
                        onClick={() => onChangeTrussConfig({ spanLength: len })}
                        className={`py-1 rounded text-[9px] font-mono-tabular font-bold border cursor-pointer ${
                          trussConfig.spanLength === len
                            ? 'bg-amber-500 border-amber-600 text-white'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {len}x
                      </button>
                    ))}
                  </div>
                </>
              )}

              {(selectedBlockType === 'truss_gable' || selectedBlockType === 'truss_pyramid_roof') && (
                <>
                  <div className="h-px bg-slate-200 my-0.5" />
                  <button
                    type="button"
                    onClick={() => onChangeTrussConfig({ whiteCanopy: !trussConfig.whiteCanopy })}
                    className={`py-1.5 px-1 rounded-lg text-[9px] font-bold border cursor-pointer text-center leading-tight ${
                      trussConfig.whiteCanopy
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    Canopy
                    <br />
                    {trussConfig.whiteCanopy ? 'ON' : 'OFF'}
                  </button>
                </>
              )}
            </>
          )}

          {/* Stage Block Shapes & Scales */}
          {showStageSub && (
            <>
              <div className="text-[8.5px] sm:text-[9px] font-bold tracking-wider uppercase text-sky-700 text-center py-0.5">
                Shape
              </div>
              {STAGE_SHAPES.map((s) => {
                const active = stageConfig.shape === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChangeStageConfig({ shape: s.id })}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1 sm:py-1.5 px-0.5 sm:px-1 rounded-lg border cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-600 border-sky-700 text-white font-bold'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {getStageShapeIcon(s.id)}
                    <span className="text-[8px] sm:text-[9px] leading-tight">{s.label}</span>
                  </button>
                );
              })}

              <div className="h-px bg-slate-200 my-0.5" />
              <div className="text-[7.5px] sm:text-[8px] font-bold uppercase text-slate-500 text-center">
                Width
              </div>
              <div className="grid grid-cols-3 gap-0.5">
                {WIDTH_SCALES.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onChangeStageConfig({ scaleW: w })}
                    className={`py-0.5 sm:py-1 rounded text-[7.5px] sm:text-[9px] font-mono-tabular font-bold border cursor-pointer leading-none ${
                      stageConfig.scaleW === w
                        ? 'bg-amber-500 border-amber-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {w}x
                  </button>
                ))}
              </div>

              <div className="text-[7.5px] sm:text-[8px] font-bold uppercase text-slate-500 text-center mt-0.5">
                Height
              </div>
              <div className="grid grid-cols-3 gap-0.5">
                {HEIGHT_SCALES.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onChangeStageConfig({ scaleH: h })}
                    className={`py-0.5 sm:py-1 rounded text-[7.5px] sm:text-[9px] font-mono-tabular font-bold border cursor-pointer leading-none ${
                      stageConfig.scaleH === h
                        ? 'bg-amber-500 border-amber-600 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    {h === 0.5 ? '.5' : `${h}x`}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* LED Wall Compact Size & Unlimited Media Controls */}
          {showLedSub && (
            <>
              <div className="text-[9px] font-bold tracking-wider uppercase text-indigo-700 text-center py-0.5">
                LED
              </div>
              {selectedBlockType === 'led_wall' && (
                <>
                  <div className="text-[9px] font-mono-tabular text-center text-slate-800 font-semibold">
                    W {ledConfig.width}m
                  </div>
                  <div className="grid grid-cols-2 gap-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeLedConfig({ width: Math.max(1, ledConfig.width - 1) })}
                      className="py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                      title="Decrease LED width"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLedConfig({ width: Math.min(12, ledConfig.width + 1) })}
                      className="py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                      title="Increase LED width"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="text-[9px] font-mono-tabular text-center text-slate-800 font-semibold mt-0.5">
                    H {ledConfig.height}m
                  </div>
                  <div className="grid grid-cols-2 gap-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeLedConfig({ height: Math.max(1, ledConfig.height - 1) })}
                      className="py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                      title="Decrease LED height"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLedConfig({ height: Math.min(8, ledConfig.height + 1) })}
                      className="py-1 rounded bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
                      title="Increase LED height"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="h-px bg-slate-200 my-0.5" />
                </>
              )}

              <button
                type="button"
                onClick={() => mediaInputRef.current?.click()}
                disabled={Boolean(ledMediaState.loading)}
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[9px] font-semibold cursor-pointer"
                title="Upload LED video or image (any size)"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{ledMediaState.loading ? 'Load…' : 'Media'}</span>
              </button>

              {ledMediaState.kind !== 'none' && (
                <>
                  {Boolean(ledMediaState.sizeBytes) && (
                    <div
                      className="text-[7.5px] font-mono-tabular text-center text-emerald-700 truncate px-0.5"
                      title={ledMediaState.name}
                    >
                      {formatMediaFileSize(ledMediaState.sizeBytes)}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => onChangeLedConfig({ useMedia: !ledConfig.useMedia })}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg border text-[9px] font-semibold cursor-pointer ${
                      ledConfig.useMedia
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}
                  >
                    <Film className="w-3 h-3" />
                    <span>{ledConfig.useMedia ? 'Video' : 'Shader'}</span>
                  </button>
                  {onClearLedMedia && (
                    <button
                      type="button"
                      onClick={onClearLedMedia}
                      className="py-1 px-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-700 text-[8px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer"
                      title="Remove uploaded LED media"
                    >
                      <X className="w-2.5 h-2.5" />
                      <span>Clear</span>
                    </button>
                  )}
                </>
              )}

              {ledMediaState.error && (
                <div
                  className="text-[7.5px] leading-tight text-rose-700 bg-rose-50 border border-rose-300 rounded p-1 text-center break-words"
                  title={ledMediaState.error}
                >
                  {ledMediaState.error.slice(0, 42)}
                </div>
              )}
            </>
          )}

          {/* Crowd & Barriers Sub-Menu */}
          {showCrowdSub && (
            <>
              <div className="text-[9px] font-bold tracking-wider uppercase text-sky-700 text-center py-0.5">
                Crowd
              </div>
              {crowdBarrierItems.map((opt) => {
                const active = selectedBlockType === opt.type;
                return (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => onSelectBlockType(opt.type)}
                    title={opt.description}
                    className={`flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg border text-center cursor-pointer transition-colors ${
                      active
                        ? 'bg-sky-600 border-sky-700 text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                    }`}
                  >
                    {getBlockIcon(opt.type)}
                    <span className="text-[9px] font-semibold leading-tight">
                      {opt.shortLabel}
                    </span>
                  </button>
                );
              })}

              {selectedBlockType === 'mojo_barrier' && (
                <>
                  <div className="h-px bg-slate-200 my-0.5" />
                  <button
                    type="button"
                    onClick={onRotate45}
                    title="Rotate barrier 45° for angled front-of-stage lines & VIP pens"
                    className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-slate-800 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5 text-sky-600" />
                    <span className="text-[9px] font-semibold leading-tight">+45° ({deg}°)</span>
                  </button>
                </>
              )}

              <div className="h-px bg-slate-200 my-0.5" />
              <button
                type="button"
                onClick={onFillArenaCrowd}
                title="Populate the front arena floor with realistic crowd sections"
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                <span className="text-[9px] font-bold leading-tight text-center">
                  Fill Arena
                  <br />
                  Crowd
                </span>
              </button>

              <button
                type="button"
                onClick={onClearCrowd}
                disabled={crowdCount === 0}
                title="Remove all placed crowd sections"
                className="flex flex-col items-center justify-center gap-0.5 py-1.5 px-1 rounded-lg bg-rose-50 hover:bg-rose-100 disabled:opacity-35 border border-rose-300 text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5 text-rose-600" />
                <span className="text-[9px] font-semibold leading-tight text-center">
                  Clear Crowd
                </span>
              </button>
            </>
          )}
            </aside>
          ) : (
            <div />
          )}

          {/* Floating 3D Directional Move Pad (Right Side, when >= 1 item selected) */}
          {selectedCount > 0 && !rfxWindowOpen && (
            <aside
              aria-label="3D Group Move Pad"
              className={`pointer-events-auto w-[144px] sm:w-[172px] max-h-full overflow-y-auto console-scroll bg-white/95 text-slate-900 border border-slate-200 rounded-2xl p-1.5 sm:p-2 shadow-2xl flex flex-col gap-1 sm:gap-1.5 shrink-0 ${
                remotePadActive ? 'mr-[112px]' : ''
              }`}
            >
          <div className="flex items-center justify-between gap-1 px-0.5">
            <span className="text-[10px] font-bold tracking-wide uppercase text-sky-700 font-mono-tabular">
              {selectedCount} Selected
            </span>
            <button
              type="button"
              onClick={onDeselectAll}
              title="Deselect all"
              className="p-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Horizontal / Depth (X & Z) D-Pad */}
          <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 text-center">
            Move X / Z (0.5m)
          </div>
          <div className="grid grid-cols-3 gap-1">
            <div />
            <HoldNudgeBtn
              onStep={() => onNudgeGroup(0, 0, -0.5)}
              title="Move Forward (-Z)"
              className="flex flex-col items-center justify-center py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 active:bg-sky-100 border border-slate-200 text-slate-800"
            >
              <ArrowUp className="w-3.5 h-3.5 text-sky-600" />
              <span className="text-[8px] font-semibold leading-none mt-0.5">Fwd</span>
            </HoldNudgeBtn>
            <div />

            <HoldNudgeBtn
              onStep={() => onNudgeGroup(-0.5, 0, 0)}
              title="Move Left (-X)"
              className="flex flex-col items-center justify-center py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 active:bg-sky-100 border border-slate-200 text-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-sky-600" />
              <span className="text-[8px] font-semibold leading-none mt-0.5">Left</span>
            </HoldNudgeBtn>
            <div className="flex items-center justify-center rounded-lg bg-slate-100 border border-slate-200 text-[9px] font-mono-tabular text-sky-700 font-bold">
              0.5
            </div>
            <HoldNudgeBtn
              onStep={() => onNudgeGroup(0.5, 0, 0)}
              title="Move Right (+X)"
              className="flex flex-col items-center justify-center py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 active:bg-sky-100 border border-slate-200 text-slate-800"
            >
              <ArrowRight className="w-3.5 h-3.5 text-sky-600" />
              <span className="text-[8px] font-semibold leading-none mt-0.5">Right</span>
            </HoldNudgeBtn>

            <div />
            <HoldNudgeBtn
              onStep={() => onNudgeGroup(0, 0, 0.5)}
              title="Move Back (+Z)"
              className="flex flex-col items-center justify-center py-1.5 rounded-lg bg-slate-50 hover:bg-sky-50 active:bg-sky-100 border border-slate-200 text-slate-800"
            >
              <ArrowDown className="w-3.5 h-3.5 text-sky-600" />
              <span className="text-[8px] font-semibold leading-none mt-0.5">Back</span>
            </HoldNudgeBtn>
            <div />
          </div>

          {/* Vertical Elevation (Y) */}
          <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 text-center mt-0.5">
            Elevation (Y)
          </div>
          <div className="grid grid-cols-2 gap-1">
            <HoldNudgeBtn
              onStep={() => onNudgeGroup(0, 0.5, 0)}
              title="Raise Group (+Y)"
              className="flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg bg-sky-50 hover:bg-sky-100 active:bg-sky-200 border border-sky-300 text-[10px] font-semibold text-sky-900"
            >
              <ChevronUp className="w-3.5 h-3.5 text-sky-600" />
              <span>Up</span>
            </HoldNudgeBtn>
            <HoldNudgeBtn
              onStep={() => onNudgeGroup(0, -0.5, 0)}
              title="Lower Group (-Y)"
              className="flex items-center justify-center gap-1 py-1.5 px-1 rounded-lg bg-sky-50 hover:bg-sky-100 active:bg-sky-200 border border-sky-300 text-[10px] font-semibold text-sky-900"
            >
              <ChevronDown className="w-3.5 h-3.5 text-sky-600" />
              <span>Down</span>
            </HoldNudgeBtn>
          </div>

          <div className="h-px bg-slate-200 my-0.5" />

          {/* 3D Gizmo Mode (Move T / Rotate R) & Omni-Directional 3D Rotation */}
          {gizmoEnabled && onChangeGizmoMode && selectedCount === 1 && (
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onChangeGizmoMode('translate')}
                title="3D Move Gizmo (Shortcut: T)"
                className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[9.5px] font-bold cursor-pointer transition-colors ${
                  gizmoMode === 'translate'
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <Move className="w-3 h-3 shrink-0" />
                <span>Move (T)</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeGizmoMode('rotate')}
                title="3D Smooth Rotate Gizmo (Shortcut: R)"
                className={`flex items-center justify-center gap-1 py-1 px-1.5 rounded-lg border text-[9.5px] font-bold cursor-pointer transition-colors ${
                  gizmoMode === 'rotate'
                    ? 'bg-fuchsia-600 border-fuchsia-600 text-white'
                    : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                }`}
              >
                <RotateCw className="w-3 h-3 shrink-0" />
                <span>Rotate (R)</span>
              </button>
            </div>
          )}

          {selectedCount === 1 && selectedRotation && onSetSelectedRotation && (
            <div className="p-1.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-col gap-1">
              <div className="flex items-center justify-between text-[9px]">
                <span className="font-bold uppercase tracking-wider text-slate-500">
                  3D Angles
                </span>
                <button
                  type="button"
                  onClick={() => onSetSelectedRotation(0, 0, 0)}
                  className="font-semibold text-sky-700 hover:underline cursor-pointer"
                >
                  Reset 0°
                </button>
              </div>
              {(
                [
                  {
                    axis: 'x',
                    label: 'Pitch X',
                    val: toSignedDeg(selectedRotation.rotX),
                    accent: 'accent-rose-600 text-rose-700',
                  },
                  {
                    axis: 'y',
                    label: 'Yaw Y',
                    val: toSignedDeg(selectedRotation.rotY),
                    accent: 'accent-sky-600 text-sky-700',
                  },
                  {
                    axis: 'z',
                    label: 'Roll Z',
                    val: toSignedDeg(selectedRotation.rotZ),
                    accent: 'accent-emerald-600 text-emerald-700',
                  },
                ] as const
              ).map((row) => (
                <div key={row.axis} className="flex items-center gap-1">
                  <span className={`w-7 text-[8.5px] font-bold ${row.accent.split(' ')[1]}`}>
                    {row.axis.toUpperCase()}
                  </span>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={row.val}
                    onChange={(e) => {
                      const rad = (Number(e.target.value) * Math.PI) / 180;
                      onSetSelectedRotation(
                        row.axis === 'x' ? rad : selectedRotation.rotX,
                        row.axis === 'y' ? rad : selectedRotation.rotY,
                        row.axis === 'z' ? rad : selectedRotation.rotZ
                      );
                    }}
                    aria-label={`Selected ${row.label}`}
                    className={`flex-1 min-w-0 h-1.5 cursor-pointer ${row.accent.split(' ')[0]}`}
                  />
                  <span className="w-7 text-right font-mono-tabular text-[8.5px] font-bold text-slate-700">
                    {row.val}°
                  </span>
                </div>
              ))}
            </div>
          )}

          {onRotateSelectedAxis && (
            <div className="flex flex-col gap-1">
              <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-500 text-center">
                3D Rotate (±15°)
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(
                  [
                    { axis: 'x', label: 'X', cls: 'text-rose-700 border-rose-200 hover:bg-rose-50' },
                    { axis: 'y', label: 'Y', cls: 'text-sky-700 border-sky-200 hover:bg-sky-50' },
                    { axis: 'z', label: 'Z', cls: 'text-emerald-700 border-emerald-200 hover:bg-emerald-50' },
                  ] as const
                ).map((item) => (
                  <div key={item.axis} className="flex flex-col gap-0.5">
                    <HoldNudgeBtn
                      onStep={() => onRotateSelectedAxis(item.axis, Math.PI / 12)}
                      title={`Rotate +15° around ${item.label}`}
                      className={`py-1 rounded border bg-slate-50 text-[9px] font-bold font-mono-tabular text-center ${item.cls}`}
                    >
                      +{item.label} 15°
                    </HoldNudgeBtn>
                    <HoldNudgeBtn
                      onStep={() => onRotateSelectedAxis(item.axis, -Math.PI / 12)}
                      title={`Rotate -15° around ${item.label}`}
                      className={`py-1 rounded border bg-slate-50 text-[9px] font-bold font-mono-tabular text-center ${item.cls}`}
                    >
                      -{item.label} 15°
                    </HoldNudgeBtn>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Group Actions */}
          <div className="flex flex-col gap-1">
            <button
              type="button"
              onClick={onRotateGroup90}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 text-[10px] font-semibold text-slate-800 cursor-pointer"
            >
              <RotateCw className="w-3 h-3 text-sky-600" />
              <span>Rotate Group 90°</span>
            </button>
            <button
              type="button"
              onClick={onDuplicateGroup}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-slate-50 hover:bg-emerald-50 border border-slate-200 text-[10px] font-semibold text-slate-800 cursor-pointer"
            >
              <Copy className="w-3 h-3 text-emerald-600" />
              <span>Duplicate Group</span>
            </button>
            <button
              type="button"
              onClick={onDeleteSelected}
              className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-[10px] font-semibold text-rose-700 cursor-pointer"
            >
              <Trash2 className="w-3 h-3 text-rose-600" />
              <span>Delete Selected</span>
            </button>
          </div>
            </aside>
          )}
        </div>

        {/* BOTTOM-LEFT DOCK: Stage Catalog Toggle + Detached Small White 🔍 Search Menu */}
        <div className="flex flex-col items-start gap-1.5 min-w-0 w-full shrink-0 safe-area-bottom">
          {catalogOpen && (
            <div className="flex flex-col items-start gap-1.5 w-full max-w-[min(calc(100vw-16px),1040px)]">
              {/* Expanded Categorized Gear Grid Drawer */}
              {libraryExpanded && (
                <div className="pointer-events-auto w-full max-h-[42dvh] sm:max-h-[44dvh] bg-white/95 border border-slate-200 rounded-xl p-2.5 shadow-[0_18px_44px_rgba(15,23,42,0.22)] flex flex-col gap-2 text-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-display font-bold text-slate-900 truncate">
                    {quickFilter === 'essentials'
                      ? 'Stage Essentials'
                      : quickFilter === 'recent'
                      ? 'Recently Used Gear'
                      : `${categoryLabels[activeCategory]}${
                          activeSubGroup !== 'All' ? ` · ${activeSubGroup}` : ''
                        }`}
                  </span>
                  <span className="text-[11px] font-mono-tabular text-sky-700 font-semibold whitespace-nowrap">
                    {visibleItems.length} {visibleItems.length === 1 ? 'piece' : 'pieces'}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 ml-auto">
                  <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 focus-within:border-sky-500 focus-within:bg-white rounded-lg px-2 h-[30px] w-40 sm:w-52 transition-colors">
                    <Search className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filter gear..."
                      aria-label="Filter equipment grid"
                      className="w-full bg-transparent text-[11.5px] text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear grid filter"
                        className="text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLibraryExpanded(false)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-[11px] font-semibold text-slate-800 flex items-center gap-1 cursor-pointer min-h-[30px] whitespace-nowrap"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>{t.close}</span>
                  </button>
                </div>
              </div>

              {visibleItems.length === 0 ? (
                <div className="py-8 flex flex-col items-center justify-center gap-2 text-center">
                  <p className="text-xs text-slate-600">
                    No equipment matches your current filter.
                  </p>
                  <button
                    type="button"
                    onClick={handleResetCatalogFilters}
                    className="px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-1.5 overflow-y-auto console-scroll pr-0.5">
                  {visibleItems.map((item) => {
                    const isSelected = !eraserMode && !selectMode && selectedBlockType === item.type;
                    const localizedShortLabel =
                      item.type === 'skull_monument'
                        ? t.scenicSkullLabel
                        : item.type === 'rex_skull'
                        ? t.scenicRexSkullLabel
                        : item.type === 'dino_horn_arch'
                        ? t.scenicHornArchLabel
                        : item.type === 'kaiju_monster'
                        ? t.scenicKaijuLabel
                        : item.type === 'circular_halo_360'
                        ? t.laserHalo360Label
                        : item.type === 'ceremonial_vase'
                        ? t.scenicVaseLabel
                        : item.type === 'kinetic_portal_gate'
                        ? t.scenicPortalLabel
                        : item.type === 'mech_guardian'
                        ? t.scenicTitanLabel
                        : item.type === 'plasma_orb_totem'
                        ? t.scenicTeslaLabel
                        : item.type === 'kinetic_truss_tri'
                        ? t.fxKineticTriLabel
                        : item.type === 'gyro_orb_mover'
                        ? t.fxGyroRingLabel
                        : item.type === 'plasma_spark_wheel'
                        ? t.fxPyroWheelLabel
                        : item.type === 'aurora_cryo_gantry'
                        ? t.fxCryoLedLabel
                        : item.shortLabel;
                    const localizedSubGroup =
                      item.subGroup === 'Festival Scenic' ? t.catSubScenic : item.subGroup;
                    const dims = getBlockDimensions(
                      item.type,
                      stageConfig,
                      ledConfig,
                      trussConfig
                    );
                    const sizeText = `${Number(dims.w.toFixed(1))}×${Number(dims.d.toFixed(1))}m`;
                    const metaText = localizedSubGroup
                      ? `${localizedSubGroup} · ${sizeText}`
                      : `${item.category} · ${sizeText}`;

                    return (
                      <button
                        key={item.type}
                        type="button"
                        onClick={() => {
                          handleChooseCatalogPiece(item.type);
                          setLibraryExpanded(false);
                        }}
                        title={`${item.label} — ${item.description}`}
                        className={`relative flex flex-col items-start justify-between p-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50 border-sky-500 text-sky-950 shadow-sm ring-1 ring-sky-500/40'
                            : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-slate-300'
                        }`}
                      >
                        <div className="w-full relative">
                          <CatalogThumbBox
                            type={item.type}
                            label={localizedShortLabel}
                            stageConfig={stageConfig}
                            ledConfig={ledConfig}
                            trussConfig={trussConfig}
                            className="h-16 sm:h-[72px]"
                          />
                        </div>
                        <span className="mt-1.5 text-[11px] font-semibold leading-tight line-clamp-1 w-full">
                          {localizedShortLabel}
                        </span>
                        <span className="text-[9px] text-slate-500 leading-tight truncate w-full font-mono-tabular">
                          {metaText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Sub-Group Filter Tabs */}
          {quickFilter === 'all' && subGroupsForCategory.length > 0 && (
            <div className="pointer-events-auto flex flex-nowrap items-center gap-1 p-0.5 rounded-lg bg-white/95 border border-slate-200 shadow-sm overflow-x-auto whitespace-nowrap no-scrollbar max-w-full">
              {subGroupsForCategory.map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setActiveSubGroup(sub)}
                  className={`px-2.5 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    activeSubGroup === sub
                      ? 'bg-violet-600 text-white'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  {sub === 'Festival Scenic' ? t.catSubScenic : sub === 'All' ? t.catAll : sub}
                </button>
              ))}
            </div>
          )}

          {/* Primary Category Tabs + Essentials / Recent + Pinned Browse Grid */}
          <div className="pointer-events-auto flex items-center gap-1 max-w-full">
            <div
              aria-label="Builder Catalog Bar"
              className="flex flex-nowrap items-center gap-0.5 p-0.5 rounded-lg bg-white/95 border border-slate-200 shadow-sm overflow-x-auto whitespace-nowrap no-scrollbar flex-1 min-w-0"
            >
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setActiveCategory(cat);
                    setActiveSubGroup('All');
                    setQuickFilter('all');
                  }}
                  className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors flex items-center gap-1 ${
                    activeCategory === cat && quickFilter === 'all'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                  }`}
                >
                  <span>{categoryLabels[cat]}</span>
                  <span className="font-mono-tabular text-[9px] opacity-80">
                    ({categoryCounts[cat]})
                  </span>
                </button>
              ))}

              <div className="w-px h-4 bg-slate-200 mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={() => setQuickFilter((q) => (q === 'essentials' ? 'all' : 'essentials'))}
                aria-pressed={quickFilter === 'essentials'}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  quickFilter === 'essentials'
                    ? 'bg-amber-500 text-white'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                Essentials
              </button>

              <button
                type="button"
                disabled={recentGearTypes.length === 0}
                onClick={() => setQuickFilter((q) => (q === 'recent' ? 'all' : 'recent'))}
                aria-pressed={quickFilter === 'recent'}
                className={`px-2 py-1 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 transition-colors ${
                  quickFilter === 'recent'
                    ? 'bg-violet-600 text-white'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-100'
                }`}
              >
                Recent ({recentGearTypes.length})
              </button>
            </div>

            <button
              type="button"
              onClick={() => setLibraryExpanded((v) => !v)}
              aria-expanded={libraryExpanded}
              title="Expand / Collapse Visual Equipment Grid"
              className={`h-[28px] px-2.5 rounded-lg border text-[10px] font-bold whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1 shadow-sm transition-colors ${
                libraryExpanded
                  ? 'bg-sky-600 border-sky-700 text-white'
                  : 'bg-white/95 border-slate-200 text-sky-700 hover:text-sky-900 hover:bg-sky-50'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>{libraryExpanded ? 'Hide Grid' : 'Grid'}</span>
            </button>
          </div>

          {!libraryExpanded && (
            <div
              aria-label="Pro Concert Gear Hotbar"
              className="pointer-events-auto w-full h-[72px] sm:h-[78px] bg-white/95 border border-slate-200 rounded-xl px-1.5 py-1 shadow-[0_14px_34px_rgba(15,23,42,0.18)] overflow-x-auto whitespace-nowrap no-scrollbar flex items-center"
            >
            {visibleItems.length === 0 ? (
              <div className="w-full flex items-center justify-center gap-2 text-xs text-slate-600">
                <span>No matching pieces.</span>
                <button
                  type="button"
                  onClick={handleResetCatalogFilters}
                  className="px-2 py-1 rounded bg-sky-600 text-white font-bold text-[11px] cursor-pointer"
                >
                  Reset
                </button>
              </div>
            ) : (
              <div className="flex flex-nowrap items-center justify-start gap-1.5 min-w-max">
                {visibleItems.map((item) => {
                  const isSelected = !eraserMode && !selectMode && selectedBlockType === item.type;
                  const localizedShortLabel =
                    item.type === 'skull_monument'
                      ? t.scenicSkullLabel
                      : item.type === 'rex_skull'
                      ? t.scenicRexSkullLabel
                      : item.type === 'dino_horn_arch'
                      ? t.scenicHornArchLabel
                      : item.type === 'kaiju_monster'
                      ? t.scenicKaijuLabel
                      : item.type === 'circular_halo_360'
                      ? t.laserHalo360Label
                      : item.type === 'ceremonial_vase'
                      ? t.scenicVaseLabel
                      : item.type === 'kinetic_portal_gate'
                      ? t.scenicPortalLabel
                      : item.type === 'mech_guardian'
                      ? t.scenicTitanLabel
                      : item.type === 'plasma_orb_totem'
                      ? t.scenicTeslaLabel
                      : item.type === 'kinetic_truss_tri'
                      ? t.fxKineticTriLabel
                      : item.type === 'gyro_orb_mover'
                      ? t.fxGyroRingLabel
                      : item.type === 'plasma_spark_wheel'
                      ? t.fxPyroWheelLabel
                      : item.type === 'aurora_cryo_gantry'
                      ? t.fxCryoLedLabel
                      : item.shortLabel;
                  return (
                    <button
                      key={item.type}
                      type="button"
                      onClick={() => handleChooseCatalogPiece(item.type)}
                      title={`${item.label} — ${item.description}`}
                      className={`relative flex flex-col items-center justify-between w-[80px] sm:w-[92px] h-[62px] sm:h-[66px] p-1 rounded-lg border transition-all cursor-pointer shrink-0 ${
                        isSelected
                          ? 'bg-sky-50 border-sky-500 text-sky-950 shadow-sm ring-1 ring-sky-500/40'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 hover:border-slate-300 hover:text-slate-950'
                      }`}
                    >
                      <div className="w-full relative">
                        <CatalogThumbBox
                          type={item.type}
                          label={localizedShortLabel}
                          stageConfig={stageConfig}
                          ledConfig={ledConfig}
                          trussConfig={trussConfig}
                          className="h-10 sm:h-11"
                        />
                      </div>
                      <span className="text-[9.5px] font-semibold leading-none truncate max-w-[96%] px-0.5">
                        {localizedShortLabel}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
            </div>
          )}
            </div>
          )}

          {/* Bottom-Left Row: [Stage ⌃] + Standalone [🔍] with detached floating white computer search menu */}
          <div className="pointer-events-auto relative flex items-center gap-1.5">
            <button
              type="button"
              data-testid="catalog-toggle"
              onClick={() => {
                setCatalogOpen((v) => {
                  const next = !v;
                  if (!next) setLibraryExpanded(false);
                  return next;
                });
              }}
              aria-expanded={catalogOpen}
              aria-label={t.catalogBtn}
              title={catalogOpen ? 'Hide Equipment Catalog' : 'Open Equipment Catalog'}
              className={`h-8 px-3 rounded-lg border text-[11px] font-display font-bold flex items-center gap-1.5 shadow-lg cursor-pointer transition-all ${
                catalogOpen
                  ? 'bg-sky-600 border-sky-600 text-white'
                  : 'bg-white/95 hover:bg-white border-slate-300 text-slate-900'
              }`}
            >
              <Layers className={`w-3.5 h-3.5 shrink-0 ${catalogOpen ? 'text-white' : 'text-sky-600'}`} />
              <span className="truncate max-w-[140px]">
                {CATALOG_ITEMS.find((i) => i.type === selectedBlockType)?.shortLabel ?? t.catalogBtn}
              </span>
              {catalogOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-white shrink-0" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              )}
            </button>

            <div ref={searchRootRef} className="relative">
              <button
                type="button"
                data-testid="catalog-search-toggle"
                onClick={() => {
                  setSearchOpen((prev) => {
                    const next = !prev;
                    if (next) {
                      window.requestAnimationFrame(() => searchInputRef.current?.focus());
                    }
                    return next;
                  });
                }}
                aria-expanded={searchOpen}
                aria-label="Search stage equipment"
                title="Search Equipment (🔍)"
                className={`h-8 w-8 rounded-lg border text-sm leading-none shadow-lg cursor-pointer flex items-center justify-center transition-colors ${
                  searchOpen
                    ? 'bg-sky-600 border-sky-600 text-white'
                    : 'bg-white/95 hover:bg-white border-slate-300 text-slate-900'
                }`}
              >
                <span aria-hidden="true">🔍</span>
              </button>

              {searchOpen && (
                <div
                  role="dialog"
                  aria-label="Quick Equipment Search"
                  className="absolute bottom-full left-0 mb-2 w-[min(calc(100vw-24px),288px)] rounded-xl bg-white text-slate-900 border border-slate-200 shadow-[0_18px_44px_rgba(15,23,42,0.24),0_2px_8px_rgba(15,23,42,0.08)] p-2 flex flex-col gap-1.5 z-50"
                >
                  <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 focus-within:border-sky-500 focus-within:bg-white rounded-lg px-2 h-8 transition-colors">
                    <Search className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setSearchOpen(false);
                        }
                      }}
                      aria-label="Search stage equipment query"
                      placeholder="Search truss, led, laser, beam..."
                      className="w-full bg-transparent text-xs text-slate-900 placeholder:text-slate-400 outline-none"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Clear equipment search"
                        className="text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    <span>{searchQuery.trim() ? 'Results' : 'Quick Picks'}</span>
                    <span className="font-mono-tabular text-sky-700">
                      {standaloneSearchItems.length}
                    </span>
                  </div>

                  <div className="max-h-[210px] overflow-y-auto console-scroll flex flex-col gap-0.5">
                    {standaloneSearchItems.length === 0 ? (
                      <div className="py-4 text-center text-xs text-slate-500">
                        No matching equipment.
                      </div>
                    ) : (
                      standaloneSearchItems.map((item) => {
                        const isSelected = !eraserMode && !selectMode && selectedBlockType === item.type;
                        const dims = getBlockDimensions(item.type, stageConfig, ledConfig, trussConfig);
                        const sizeText = `${Number(dims.w.toFixed(1))}×${Number(dims.d.toFixed(1))}m`;
                        return (
                          <button
                            key={item.type}
                            type="button"
                            onClick={() => {
                              handleChooseCatalogPiece(item.type);
                              setSearchOpen(false);
                            }}
                            className={`w-full px-2 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-sky-50 border-sky-400 text-sky-900 font-semibold'
                                : 'bg-slate-50/70 border-transparent hover:bg-slate-100 text-slate-800'
                            }`}
                          >
                            <span className="truncate text-[11.5px] font-medium">
                              {item.shortLabel}
                            </span>
                            <span className="text-[10px] font-mono-tabular text-slate-400 shrink-0">
                              {sizeText}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Quick Smooth 3D Omni-Directional Rotation Popover */}
            <div ref={rotRootRef} className="relative">
              <button
                type="button"
                data-testid="builder-3d-rotation-toggle"
                onClick={() => setRotPopoverOpen((v) => !v)}
                aria-expanded={rotPopoverOpen}
                aria-label="Smooth 3D Rotation X Y Z"
                title="Smooth 3D Rotation (Pitch X, Yaw Y, Roll Z)"
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-mono-tabular font-bold shadow-lg cursor-pointer flex items-center gap-1.5 transition-colors ${
                  rotPopoverOpen || hasCustom3dRot
                    ? 'bg-fuchsia-600 border-fuchsia-600 text-white'
                    : 'bg-white/95 hover:bg-white border-slate-300 text-slate-900'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5 shrink-0" />
                <span>3D {degX}/{degY}/{degZ}°</span>
              </button>

              {rotPopoverOpen && onSetBuildRotation && (
                <div
                  role="dialog"
                  aria-label="Smooth 3D Orientation Control"
                  className="absolute bottom-full left-0 mb-2 w-[min(calc(100vw-24px),280px)] rounded-xl bg-white text-slate-900 border border-slate-200 shadow-[0_18px_44px_rgba(15,23,42,0.24)] p-2.5 flex flex-col gap-2 z-50"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-display font-bold text-slate-900">
                      Smooth 3D Rotation (All Angles)
                    </span>
                    <button
                      type="button"
                      onClick={() => onSetBuildRotation(0, 0, 0)}
                      className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-[10px] font-semibold text-slate-700 flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>0°</span>
                    </button>
                  </div>

                  {(
                    [
                      { key: 'X', label: 'Pitch X (Up/Down)', val: degX, accent: 'accent-rose-600 text-rose-700' },
                      { key: 'Y', label: 'Yaw Y (Spin L/R)', val: degY, accent: 'accent-sky-600 text-sky-700' },
                      { key: 'Z', label: 'Roll Z (Tilt L/R)', val: degZ, accent: 'accent-emerald-600 text-emerald-700' },
                    ] as const
                  ).map((ax) => (
                    <div key={ax.key} className="flex flex-col gap-0.5">
                      <div className="flex items-center justify-between text-[10px]">
                        <span className={`font-semibold ${ax.accent.split(' ')[1]}`}>{ax.label}</span>
                        <div className="flex items-center gap-1 font-mono-tabular">
                          <button
                            type="button"
                            onClick={() => {
                              const nextDeg = Math.max(-180, ax.val - 15);
                              const rad = (nextDeg * Math.PI) / 180;
                              onSetBuildRotation(
                                ax.key === 'X' ? rad : buildRotX,
                                ax.key === 'Y' ? rad : buildRotY,
                                ax.key === 'Z' ? rad : buildRotZ
                              );
                            }}
                            className="px-1.5 py-0.2 rounded bg-slate-100 hover:bg-slate-200 text-[9.5px] font-bold text-slate-700 cursor-pointer"
                          >
                            -15°
                          </button>
                          <span className="w-9 text-center font-bold text-slate-900">{ax.val}°</span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextDeg = Math.min(180, ax.val + 15);
                              const rad = (nextDeg * Math.PI) / 180;
                              onSetBuildRotation(
                                ax.key === 'X' ? rad : buildRotX,
                                ax.key === 'Y' ? rad : buildRotY,
                                ax.key === 'Z' ? rad : buildRotZ
                              );
                            }}
                            className="px-1.5 py-0.2 rounded bg-slate-100 hover:bg-slate-200 text-[9.5px] font-bold text-slate-700 cursor-pointer"
                          >
                            +15°
                          </button>
                        </div>
                      </div>
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={1}
                        value={ax.val}
                        onChange={(e) => {
                          const rad = (Number(e.target.value) * Math.PI) / 180;
                          onSetBuildRotation(
                            ax.key === 'X' ? rad : buildRotX,
                            ax.key === 'Y' ? rad : buildRotY,
                            ax.key === 'Z' ? rad : buildRotZ
                          );
                        }}
                        aria-label={`Smooth ${ax.label}`}
                        className={`w-full h-1.5 cursor-pointer ${ax.accent.split(' ')[0]}`}
                      />
                    </div>
                  ))}

                  <div className="grid grid-cols-4 gap-1 pt-1 border-t border-slate-100">
                    {[
                      { label: '0° Flat', rx: 0, rz: 0 },
                      { label: '45° Incl.', rx: Math.PI / 4, rz: 0 },
                      { label: '90° Vert.', rx: Math.PI / 2, rz: 0 },
                      { label: '180° Flip', rx: Math.PI, rz: 0 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => onSetBuildRotation(preset.rx, buildRotY, preset.rz)}
                        className="py-1 px-1 rounded-md bg-slate-50 hover:bg-fuchsia-50 border border-slate-200 text-[9.5px] font-semibold text-slate-700 cursor-pointer truncate"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
