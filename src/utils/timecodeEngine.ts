import {
  CATALOG_ITEMS,
  isAnyLedWallType,
  isControlSystemType,
  isCrowdOrBarrierType,
  isExpandedLightingFxType,
  isFireworkMortarType,
  isHybridStrobeType,
  isKineticSystemType,
  isPixelBarType,
  isProLaserType,
  type BlockType,
  type ConsoleState,
  type PieceFxConfig,
  type VoxelBlock,
} from '../types/stage';
import { sanitizePieceFxPatch } from '../stage/fxResolver';

export type TimelineTrackId =
  | 'master'
  | 'lasers'
  | 'lighting'
  | 'led'
  | 'fx'
  | 'crowd'
  | 'camera';

export type TimelineCueAction =
  | 'console_patch'
  | 'power_on'
  | 'blackout'
  | 'color_palette'
  | 'laser_pattern'
  | 'strobe_on'
  | 'strobe_off'
  | 'fireworks'
  | 'pyro_burst'
  | 'cryo_burst'
  | 'confetti'
  | 'streamers'
  | 'waterfall_on'
  | 'waterfall_off'
  | 'balloons_on'
  | 'balloons_off'
  | 'wristbands'
  | 'gobo'
  | 'camera'
  | 'dimmer';

export interface TimelineCue {
  id: string;
  timeSec: number;
  durationSec?: number;
  track: TimelineTrackId;
  action: TimelineCueAction;
  label: string;
  color: string;
  value?: string;
  fadeSec?: number;
  fadeOutSec?: number;
  targetBlockId?: string;
  pieceFx?: PieceFxConfig;
  consolePatch?: Partial<ConsoleState>;
  ledUseMedia?: boolean;
  triggerFireworks?: boolean;
  triggerStreamers?: boolean;
  triggerHeavyDrop?: boolean;
}

export interface TimelineMarker {
  id: string;
  timeSec: number;
  label: string;
  color: string;
}

export type TimecodeDisplayFormat = 'smpte' | 'seconds' | 'beats';

export interface TimecodeShow {
  v: 1;
  name: string;
  bpm: number;
  durationSec: number;
  cues: TimelineCue[];
  markers?: TimelineMarker[];
  mutedTracks?: TimelineTrackId[];
  soloTracks?: TimelineTrackId[];
  lockedTracks?: TimelineTrackId[];
  mutedZoneKeys?: string[];
  loopStartSec?: number;
  loopEndSec?: number;
}

export const TIMECODE_STORAGE_KEY = 'beyond3d_timecode_show_v1';
export const MIN_CUE_DURATION_SEC = 0.1;
export const MAX_CUE_DURATION_SEC = 3600;
export const MAX_SHOW_DURATION_SEC = 3600;

export function clampCueDurationSec(sec: number): number {
  const safe = Number.isFinite(sec) ? sec : 2.5;
  return Math.max(
    MIN_CUE_DURATION_SEC,
    Math.min(MAX_CUE_DURATION_SEC, Math.round(safe * 100) / 100)
  );
}

export function splitDurationToMinSec(totalSec: number): {
  minutes: number;
  seconds: number;
} {
  const safe = clampCueDurationSec(totalSec);
  const minutes = Math.floor(safe / 60);
  const rem = Math.round((safe - minutes * 60) * 10) / 10;
  if (rem >= 60) {
    return { minutes: Math.min(60, minutes + 1), seconds: 0 };
  }
  return { minutes, seconds: rem };
}

export function composeDurationFromMinSec(minutes: number, seconds: number): number {
  const safeMin = Math.max(0, Math.min(60, Number.isFinite(minutes) ? Math.floor(minutes) : 0));
  const safeSec = Math.max(0, Math.min(59.9, Number.isFinite(seconds) ? seconds : 0));
  return clampCueDurationSec(safeMin * 60 + safeSec);
}

export function formatCueDurationCompact(totalSec: number): string {
  const safe = clampCueDurationSec(totalSec);
  if (safe < 60) return `${safe.toFixed(1)}s`;
  const { minutes, seconds } = splitDurationToMinSec(safe);
  if (seconds === 0) return `${minutes}m`;
  const secStr = Number.isInteger(seconds) ? `${seconds}s` : `${seconds.toFixed(1)}s`;
  return `${minutes}m ${secStr}`;
}

export function computeAutoExpandedShowDuration(
  currentShowDurationSec: number,
  cueStartSec: number,
  cueDurationSec: number
): number {
  const endSec = Math.ceil(Math.max(0, cueStartSec) + clampCueDurationSec(cueDurationSec));
  return Math.max(8, Math.min(MAX_SHOW_DURATION_SEC, Math.max(currentShowDurationSec, endSec)));
}

export interface TimelineTrackMeta {
  id: TimelineTrackId;
  label: string;
  labelFr: string;
  labelDe: string;
  labelAr: string;
  accent: string;
  alwaysAvailable?: boolean;
}

export const TIMELINE_TRACKS: readonly TimelineTrackMeta[] = [
  {
    id: 'lasers',
    label: 'Lasers & Beams',
    labelFr: 'Lasers & Faisceaux',
    labelDe: 'Laser & Strahlen',
    labelAr: 'الليزر والأشعة',
    accent: '#22d3ee',
  },
  {
    id: 'lighting',
    label: 'Movers & Lights',
    labelFr: 'Lyres & Lumières',
    labelDe: 'Moving Heads & Licht',
    labelAr: 'الإضاءة والمتحركات',
    accent: '#f59e0b',
  },
  {
    id: 'led',
    label: 'LED Screens',
    labelFr: 'Écrans LED',
    labelDe: 'LED-Wände',
    labelAr: 'شاشات LED',
    accent: '#10b981',
  },
  {
    id: 'fx',
    label: 'Pyro, Cryo & Smoke',
    labelFr: 'Pyro, Cryo & Fumée',
    labelDe: 'Pyro, Cryo & Nebel',
    labelAr: 'الناريات والدخان',
    accent: '#fb7185',
  },
  {
    id: 'crowd',
    label: 'Crowd & Wristbands',
    labelFr: 'Public & Bracelets',
    labelDe: 'Publikum & Bänder',
    labelAr: 'الجمهور والأساور',
    accent: '#ec4899',
  },
  {
    id: 'master',
    label: 'Master, DMX & Macros',
    labelFr: 'Master, DMX & Macros',
    labelDe: 'Master, DMX & Makros',
    labelAr: 'الماستر و DMX',
    accent: '#34d399',
    alwaysAvailable: true,
  },
  {
    id: 'camera',
    label: 'Camera Cuts',
    labelFr: 'Angles Caméra',
    labelDe: 'Kameraschnitte',
    labelAr: 'زوايا الكاميرا',
    accent: '#a78bfa',
    alwaysAvailable: true,
  },
] as const;

export interface ShowTimelineComponentSummary {
  trackId: TimelineTrackId;
  label: string;
  labelFr: string;
  labelDe: string;
  labelAr: string;
  accent: string;
  inShow: boolean;
  alwaysAvailable: boolean;
  blockCount: number;
  fixtureNames: string[];
}

const PYRO_AND_ATMOS_TYPES = new Set<string>([
  'cryo_jet',
  'aurora_cryo_gantry',
  'spark_fountain',
  'plasma_spark_wheel',
  'flame_jet',
  'flame_cannon',
  'haze_machine',
  'confetti_stadium_blower',
  'low_fog_chiller',
  'pyro_mortar_rack',
  'pyro_mine_box',
  'co2_cryo_bazooka',
  'bubble_snow_machine',
]);

const LIGHTING_TYPES = new Set<string>([
  'beam_mover',
  'wash_mover',
  'gyro_orb_mover',
  'blinder',
  'fx_followspot_pro',
  'fx_festoon_arch',
]);

const CATALOG_LABEL_BY_TYPE: Map<BlockType, string> = new Map(
  CATALOG_ITEMS.map((item) => [item.type, item.shortLabel || item.label])
);

export function classifyBlockTimelineTrack(type: BlockType): TimelineTrackId | null {
  if (type === 'laser_bounce_mirror' || isProLaserType(type)) return 'lasers';
  if (isAnyLedWallType(type)) return 'led';
  if (PYRO_AND_ATMOS_TYPES.has(type) || isFireworkMortarType(type)) return 'fx';
  if (
    LIGHTING_TYPES.has(type) ||
    isPixelBarType(type) ||
    isHybridStrobeType(type) ||
    isKineticSystemType(type) ||
    isExpandedLightingFxType(type)
  ) {
    return 'lighting';
  }
  if (isCrowdOrBarrierType(type)) return 'crowd';
  if (isControlSystemType(type)) return 'master';
  return null;
}

export function extractShowTimelineComponents(
  blocks: readonly VoxelBlock[]
): ShowTimelineComponentSummary[] {
  const counts: Record<TimelineTrackId, number> = {
    lasers: 0,
    lighting: 0,
    led: 0,
    fx: 0,
    crowd: 0,
    master: 0,
    camera: 0,
  };
  const namesByTrack: Record<TimelineTrackId, Set<string>> = {
    lasers: new Set(),
    lighting: new Set(),
    led: new Set(),
    fx: new Set(),
    crowd: new Set(),
    master: new Set(),
    camera: new Set(),
  };

  for (const b of blocks) {
    const tr = classifyBlockTimelineTrack(b.type);
    if (!tr) continue;
    counts[tr] += 1;
    const shortName = CATALOG_LABEL_BY_TYPE.get(b.type) ?? b.type.replace(/_/g, ' ');
    namesByTrack[tr].add(shortName);
  }

  return TIMELINE_TRACKS.map((tr) => ({
    trackId: tr.id,
    label: tr.label,
    labelFr: tr.labelFr,
    labelDe: tr.labelDe,
    labelAr: tr.labelAr,
    accent: tr.accent,
    alwaysAvailable: Boolean(tr.alwaysAvailable),
    inShow: Boolean(tr.alwaysAvailable) || counts[tr.id] > 0,
    blockCount: counts[tr.id],
    fixtureNames: Array.from(namesByTrack[tr.id]).slice(0, 6),
  }));
}

export type StageFxCategory = 'laser' | 'light' | 'led' | 'pyro' | 'crowd' | 'camera' | 'master';

export interface StageTimecodeTrack {
  key: string; // block.id for placed stage units, or 'camera' / 'master'
  blockId?: string;
  blockType?: BlockType;
  trackId: TimelineTrackId;
  fxCategory: StageFxCategory;
  label: string;
  shortLabel: string;
  accent: string;
  isSystemTrack?: boolean;
  gx?: number;
  gy?: number;
  gz?: number;
}

export function getStageFxCategoryForTrack(
  trackId: TimelineTrackId,
  blockType?: BlockType
): StageFxCategory {
  if (trackId === 'lasers') return 'laser';
  if (trackId === 'lighting') return 'light';
  if (trackId === 'led') return 'led';
  if (trackId === 'fx') return 'pyro';
  if (trackId === 'crowd') return 'crowd';
  if (trackId === 'camera') return 'camera';
  if (blockType && isProLaserType(blockType)) return 'laser';
  return 'master';
}

export function extractStageTimecodeTracks(
  blocks: readonly VoxelBlock[],
  includeSystemTracks = true
): StageTimecodeTrack[] {
  const placed: Array<{ block: VoxelBlock; trackId: TimelineTrackId; baseName: string }> = [];
  for (const b of blocks) {
    const tr = classifyBlockTimelineTrack(b.type);
    if (!tr || tr === 'master') continue;
    const baseName = CATALOG_LABEL_BY_TYPE.get(b.type) ?? b.type.replace(/_/g, ' ');
    placed.push({ block: b, trackId: tr, baseName });
  }

  const orderWeight: Record<TimelineTrackId, number> = {
    lasers: 0,
    lighting: 1,
    fx: 2,
    led: 3,
    crowd: 4,
    camera: 5,
    master: 6,
  };
  placed.sort((a, b) => {
    const wa = orderWeight[a.trackId] ?? 9;
    const wb = orderWeight[b.trackId] ?? 9;
    if (wa !== wb) return wa - wb;
    if (a.baseName !== b.baseName) return a.baseName.localeCompare(b.baseName);
    if (Math.abs(a.block.gx - b.block.gx) > 0.1) return a.block.gx - b.block.gx;
    if (Math.abs(a.block.gy - b.block.gy) > 0.1) return a.block.gy - b.block.gy;
    return a.block.id.localeCompare(b.block.id);
  });

  const typeTotals = new Map<BlockType, number>();
  for (const item of placed) {
    typeTotals.set(item.block.type, (typeTotals.get(item.block.type) ?? 0) + 1);
  }
  const typeCounters = new Map<BlockType, number>();

  const tracks: StageTimecodeTrack[] = placed.map(({ block, trackId, baseName }) => {
    const nextIdx = (typeCounters.get(block.type) ?? 0) + 1;
    typeCounters.set(block.type, nextIdx);
    const total = typeTotals.get(block.type) ?? 1;
    const meta = TIMELINE_TRACKS.find((t) => t.id === trackId) ?? TIMELINE_TRACKS[0];
    const numberedLabel = total > 1 ? `${baseName} #${nextIdx}` : `${baseName} #1`;
    return {
      key: block.id,
      blockId: block.id,
      blockType: block.type,
      trackId,
      fxCategory: getStageFxCategoryForTrack(trackId, block.type),
      label: numberedLabel,
      shortLabel: `#${nextIdx}`,
      accent: meta.accent,
      gx: block.gx,
      gy: block.gy,
      gz: block.gz,
    };
  });

  if (includeSystemTracks) {
    tracks.push(
      {
        key: 'camera',
        trackId: 'camera',
        fxCategory: 'camera',
        label: 'Camera Cuts',
        shortLabel: 'CAM',
        accent: '#a78bfa',
        isSystemTrack: true,
      },
      {
        key: 'master',
        trackId: 'master',
        fxCategory: 'master',
        label: 'Master / Dimmer',
        shortLabel: 'MST',
        accent: '#34d399',
        isSystemTrack: true,
      }
    );
  }

  return tracks;
}

export function createClipForStageTrack(
  stageTrack: StageTimecodeTrack,
  timeSec: number,
  currentConsole: ConsoleState,
  currentLedUseMedia: boolean,
  language: 'en' | 'fr' | 'de' | 'ar' = 'en',
  pieceFxOverride?: PieceFxConfig
): TimelineCue {
  if (!stageTrack.blockId) {
    return createDefaultClipForTrack(
      stageTrack.trackId,
      timeSec,
      currentConsole,
      currentLedUseMedia,
      language
    );
  }

  const id = `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const t = Math.max(0, Math.round(timeSec * 100) / 100);

  if (stageTrack.fxCategory === 'laser') {
    const pattern = pieceFxOverride?.laserPattern && pieceFxOverride.laserPattern !== 'inherit'
      ? pieceFxOverride.laserPattern
      : 'sine_wave_sheet';
    const color = pieceFxOverride?.color ?? '#00f0ff';
    const patName =
      pattern === 'single_beam'
        ? 'Laser Gun'
        : pattern === 'sine_wave_sheet'
        ? 'Flatwave'
        : pattern.replace(/_/g, ' ');
    return {
      id,
      timeSec: t,
      durationSec: 3.0,
      track: 'lasers',
      action: 'console_patch',
      targetBlockId: stageTrack.blockId,
      label: patName,
      color,
      pieceFx: {
        enabled: true,
        laserPattern: pattern,
        color,
        chop: Boolean(pieceFxOverride?.chop),
        speedMul: pieceFxOverride?.speedMul ?? 1,
        intensityMul: pieceFxOverride?.intensityMul ?? 1,
      },
    };
  }

  if (stageTrack.fxCategory === 'light') {
    const lightMode = pieceFxOverride?.lightMode && pieceFxOverride.lightMode !== 'inherit'
      ? pieceFxOverride.lightMode
      : 'beam';
    const color = pieceFxOverride?.color ?? '#38bdf8';
    return {
      id,
      timeSec: t,
      durationSec: 3.0,
      track: 'lighting',
      action: 'console_patch',
      targetBlockId: stageTrack.blockId,
      label: `${lightMode.toUpperCase()}`,
      color,
      pieceFx: {
        enabled: true,
        lightMode,
        color,
        chop: Boolean(pieceFxOverride?.chop),
        speedMul: pieceFxOverride?.speedMul ?? 1,
        intensityMul: pieceFxOverride?.intensityMul ?? 1,
      },
    };
  }

  if (stageTrack.fxCategory === 'pyro') {
    const color = pieceFxOverride?.color ?? '#f97316';
    const triggerFireworks = stageTrack.blockType ? isFireworkMortarType(stageTrack.blockType) : false;
    const triggerStreamers = stageTrack.blockType === 'confetti_stadium_blower';
    return {
      id,
      timeSec: t,
      durationSec: 2.5,
      track: 'fx',
      action: 'console_patch',
      targetBlockId: stageTrack.blockId,
      label: triggerFireworks ? 'Fireworks' : triggerStreamers ? 'Confetti' : 'Pyro Active',
      color,
      triggerFireworks: triggerFireworks || undefined,
      triggerStreamers: triggerStreamers || undefined,
      pieceFx: {
        enabled: true,
        pyroMode: pieceFxOverride?.pyroMode ?? 'active',
        intensityMul: pieceFxOverride?.intensityMul ?? 1,
      },
    };
  }

  if (stageTrack.fxCategory === 'led') {
    const color = pieceFxOverride?.color ?? '#10b981';
    return {
      id,
      timeSec: t,
      durationSec: 4.0,
      track: 'led',
      action: 'console_patch',
      targetBlockId: stageTrack.blockId,
      label: 'LED Active',
      color,
      ledUseMedia: currentLedUseMedia,
      pieceFx: {
        enabled: true,
        color,
        intensityMul: pieceFxOverride?.intensityMul ?? 1,
      },
    };
  }

  return {
    id,
    timeSec: t,
    durationSec: 4.0,
    track: stageTrack.trackId,
    action: 'console_patch',
    targetBlockId: stageTrack.blockId,
    label: stageTrack.label,
    color: pieceFxOverride?.color ?? stageTrack.accent,
    pieceFx: {
      enabled: true,
      color: pieceFxOverride?.color ?? stageTrack.accent,
      intensityMul: pieceFxOverride?.intensityMul ?? 1,
    },
  };
}

export function resolveEffectiveConsolePatchForCue(cue: TimelineCue): Partial<ConsoleState> {
  if (cue.consolePatch && Object.keys(cue.consolePatch).length > 0) {
    return { ...cue.consolePatch };
  }
  switch (cue.action) {
    case 'power_on':
      return { masterPower: true, masterDimmer: 0.95 };
    case 'blackout':
      return { masterPower: false, manualStrobeHold: false };
    case 'color_palette': {
      const val = cue.value || 'cyan';
      if (val === 'amber' || val === 'gold') {
        return {
          colorPalette: 'gold',
          laserColorPalette: 'gold',
          lightColorPalette: 'amber',
          ledColorPalette: 'gold',
        };
      }
      if (val === 'magenta' || val === 'purple') {
        return {
          colorPalette: 'purple',
          laserColorPalette: 'uv_purple',
          lightColorPalette: 'electric_purple',
          ledColorPalette: 'electric_purple',
        };
      }
      if (val === 'rainbow') {
        return {
          colorPalette: 'rainbow',
          laserColorPalette: 'rainbow',
          lightColorPalette: 'color_chase',
          ledColorPalette: 'rgb_spectrum',
        };
      }
      return {
        colorPalette: 'cyan',
        laserColorPalette: 'cyber_cyan',
        lightColorPalette: 'cyan',
        ledColorPalette: 'cyber_cyan',
      };
    }
    case 'laser_pattern':
      return {
        masterPower: true,
        laserPattern: (cue.value as ConsoleState['laserPattern']) || 'fan',
      };
    case 'strobe_on':
      return { masterPower: true, manualStrobeHold: true };
    case 'strobe_off':
      return { manualStrobeHold: false };
    case 'pyro_burst':
      return { masterPower: true, flamesBurst: true };
    case 'cryo_burst':
      return { masterPower: true, cryoBurst: true };
    case 'waterfall_on':
      return { masterPower: true, waterfallPyroActive: true };
    case 'waterfall_off':
      return { waterfallPyroActive: false };
    case 'balloons_on':
      return { arenaBalloonsActive: true };
    case 'balloons_off':
      return { arenaBalloonsActive: false };
    case 'wristbands':
      return {
        masterPower: true,
        wristbandMode: (cue.value as ConsoleState['wristbandMode']) || 'wave',
      };
    case 'gobo':
      return {
        masterPower: true,
        goboPattern: (cue.value as ConsoleState['goboPattern']) || 'star',
      };
    case 'dimmer': {
      const v = Math.max(0, Math.min(1, Number(cue.value) || 1));
      return { masterDimmer: v };
    }
    case 'camera': {
      const camMap: Record<string, ConsoleState['activeCamPreset']> = {
        front: 'front',
        top: 'top',
        angle: 'crowd',
        crowd: 'crowd',
        crowd_pov: 'rail',
        rail: 'rail',
        dj_pov: 'dj',
        dj: 'dj',
      };
      return {
        cinemaOrbit: false,
        activeCamPreset: camMap[cue.value || 'front'] ?? 'front',
      };
    }
    default:
      return {};
  }
}

export type FxQuickPresetId =
  | 'flames'
  | 'flame_cannon'
  | 'cryo'
  | 'sparks'
  | 'fireworks'
  | 'streamers'
  | 'waterfall'
  | 'smoke'
  | 'haze';

export interface FxQuickPreset {
  id: FxQuickPresetId;
  emoji: string;
  label: string;
  labelFr: string;
  labelDe: string;
  labelAr: string;
  color: string;
  durationSec: number;
  patch: Partial<ConsoleState>;
  triggerFireworks?: boolean;
  triggerStreamers?: boolean;
}

export const FX_QUICK_PRESETS: readonly FxQuickPreset[] = [
  {
    id: 'flames',
    emoji: '🔥',
    label: 'Flame Jets',
    labelFr: 'Jets de Flammes',
    labelDe: 'Flammenwerfer',
    labelAr: 'نار / لهب',
    color: '#f97316',
    durationSec: 2.5,
    patch: { masterPower: true, flamesBurst: true, flameCannonHold: true },
  },
  {
    id: 'flame_cannon',
    emoji: '🌋',
    label: 'Flame Cannon',
    labelFr: 'Canon Flamme',
    labelDe: 'Feuerkanone',
    labelAr: 'مدفع النار',
    color: '#ef4444',
    durationSec: 2.5,
    patch: { masterPower: true, flameCannonHold: true },
  },
  {
    id: 'cryo',
    emoji: '❄️',
    label: 'CO2 Cryo',
    labelFr: 'Jet CO2 Cryo',
    labelDe: 'CO2-Cryo',
    labelAr: 'غاز Cryo',
    color: '#38bdf8',
    durationSec: 2.5,
    patch: { masterPower: true, cryoBurst: true },
  },
  {
    id: 'sparks',
    emoji: '✨',
    label: 'Cold Sparks',
    labelFr: 'Étincelles',
    labelDe: 'Kaltfunken',
    labelAr: 'شرار بارد',
    color: '#fde047',
    durationSec: 3.0,
    patch: { masterPower: true, sparksBurst: true },
  },
  {
    id: 'fireworks',
    emoji: '🎆',
    label: 'Fireworks',
    labelFr: 'Feux Artifice',
    labelDe: 'Feuerwerk',
    labelAr: 'ألعاب نارية',
    color: '#fbbf24',
    durationSec: 2.5,
    patch: { masterPower: true },
    triggerFireworks: true,
  },
  {
    id: 'streamers',
    emoji: '🎉',
    label: 'Confetti',
    labelFr: 'Confettis',
    labelDe: 'Konfetti',
    labelAr: 'كونفيتي',
    color: '#e879f9',
    durationSec: 3.0,
    patch: { masterPower: true },
    triggerStreamers: true,
  },
  {
    id: 'waterfall',
    emoji: '🌟',
    label: 'Waterfall',
    labelFr: 'Cascade Pyro',
    labelDe: 'Wasserfall',
    labelAr: 'شلال ناري',
    color: '#f59e0b',
    durationSec: 4.0,
    patch: { masterPower: true, waterfallPyroActive: true },
  },
  {
    id: 'smoke',
    emoji: '💨',
    label: 'Mega Smoke',
    labelFr: 'Méga Fumée',
    labelDe: 'Mega-Nebel',
    labelAr: 'دخان كثيف',
    color: '#cbd5e1',
    durationSec: 4.0,
    patch: { masterPower: true, megaSmokeActive: true },
  },
  {
    id: 'haze',
    emoji: '🌫️',
    label: 'Haze 85%',
    labelFr: 'Brume 85%',
    labelDe: 'Haze 85%',
    labelAr: 'ضباب 85%',
    color: '#94a3b8',
    durationSec: 4.0,
    patch: { masterPower: true, hazeDensity: 0.85 },
  },
] as const;

export function createFxPresetClip(
  presetId: FxQuickPresetId,
  timeSec: number,
  currentConsole: ConsoleState,
  language: 'en' | 'fr' | 'de' | 'ar' = 'en'
): TimelineCue {
  const preset = FX_QUICK_PRESETS.find((p) => p.id === presetId) ?? FX_QUICK_PRESETS[0];
  const id = `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const t = Math.max(0, Math.round(timeSec * 100) / 100);
  const title =
    language === 'ar'
      ? preset.labelAr
      : language === 'fr'
      ? preset.labelFr
      : language === 'de'
      ? preset.labelDe
      : preset.label;
  return {
    id,
    timeSec: t,
    durationSec: preset.durationSec,
    track: 'fx',
    action: 'console_patch',
    label: `${preset.emoji} ${title}`,
    color: preset.color,
    triggerFireworks: preset.triggerFireworks,
    triggerStreamers: preset.triggerStreamers,
    consolePatch: {
      masterPower: true,
      flamesBurst: false,
      flameCannonHold: false,
      cryoBurst: false,
      sparksBurst: false,
      hazeDensity: currentConsole.hazeDensity,
      ...preset.patch,
    },
  };
}

export function createDefaultClipForTrack(
  trackId: TimelineTrackId,
  timeSec: number,
  currentConsole: ConsoleState,
  currentLedUseMedia: boolean,
  language: 'en' | 'fr' | 'de' | 'ar' = 'en'
): TimelineCue {
  const id = `tc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const t = Math.max(0, Math.round(timeSec * 100) / 100);
  const trackMeta = TIMELINE_TRACKS.find((tr) => tr.id === trackId) ?? TIMELINE_TRACKS[0];
  const color = trackMeta.accent;

  switch (trackId) {
    case 'lasers':
      return {
        id,
        timeSec: t,
        durationSec: 3.0,
        track: 'lasers',
        action: 'console_patch',
        label:
          language === 'ar'
            ? `ليزر: ${currentConsole.laserPattern}`
            : `Laser: ${currentConsole.laserPattern}`,
        color,
        fadeSec: 0,
        consolePatch: {
          masterPower: true,
          laserPattern: currentConsole.laserPattern,
          laserColorPalette: currentConsole.laserColorPalette,
          laserDualSplit: currentConsole.laserDualSplit,
          beamSpread: currentConsole.beamSpread,
          patternRotate: currentConsole.patternRotate,
          movementSpeed: currentConsole.movementSpeed,
          manualTiltHeight: currentConsole.manualTiltHeight,
          logoLasText: currentConsole.logoLasText,
          laserOverdriveHold: false,
          activeGroups: { ...currentConsole.activeGroups },
        },
      };
    case 'lighting':
      return {
        id,
        timeSec: t,
        durationSec: 3.0,
        track: 'lighting',
        action: 'console_patch',
        label:
          language === 'ar'
            ? 'مشهد أضواء'
            : language === 'fr'
            ? 'Scène Lyres'
            : language === 'de'
            ? 'Licht-Szene'
            : 'Lights Scene',
        color,
        fadeSec: 0.5,
        consolePatch: {
          masterPower: true,
          lightColorPalette: currentConsole.lightColorPalette,
          goboPattern: currentConsole.goboPattern ?? 'none',
          movementPreset: currentConsole.movementPreset,
          beamZoom: currentConsole.beamZoom,
          movementSpeed: currentConsole.movementSpeed,
          moverPanOffset: currentConsole.moverPanOffset,
          moverTiltOffset: currentConsole.moverTiltOffset,
          prismGobo: currentConsole.prismGobo,
          chopShutter: currentConsole.chopShutter,
          beamTwist: currentConsole.beamTwist,
          verticalSweep: currentConsole.verticalSweep,
          horizontalPanScan: currentConsole.horizontalPanScan,
          manualStrobeHold: false,
          manualBlinderHold: false,
          tiltBeatAutoActive: Boolean(currentConsole.tiltBeatAutoActive),
          tiltBeatBpm: currentConsole.tiltBeatBpm ?? 150,
          activeGroups: { ...currentConsole.activeGroups, movingHeads: true },
        },
      };
    case 'led':
      return {
        id,
        timeSec: t,
        durationSec: 4.0,
        track: 'led',
        action: 'console_patch',
        label:
          language === 'ar'
            ? 'شاشة LED'
            : language === 'fr'
            ? 'Écran LED'
            : language === 'de'
            ? 'LED-Wand'
            : 'LED Wall',
        color,
        fadeSec: 0.5,
        ledUseMedia: currentLedUseMedia,
        consolePatch: {
          masterPower: true,
          ledColorPalette: currentConsole.ledColorPalette,
          ledBrightness: currentConsole.ledBrightness,
          ledBrandBanner: currentConsole.ledBrandBanner,
          logoLasText: currentConsole.logoLasText,
          activeGroups: { ...currentConsole.activeGroups, ledWall: true },
        },
      };
    case 'fx':
      return createFxPresetClip('flames', t, currentConsole, language);
    case 'crowd':
      return {
        id,
        timeSec: t,
        durationSec: 4.0,
        track: 'crowd',
        action: 'console_patch',
        label:
          language === 'ar'
            ? 'الجمهور والأساور'
            : language === 'fr'
            ? 'Public & Bracelets'
            : language === 'de'
            ? 'Publikum FX'
            : 'Crowd & Bands',
        color,
        consolePatch: {
          masterPower: true,
          wristbandMode: currentConsole.wristbandMode === 'off' ? 'wave' : currentConsole.wristbandMode,
          arenaBalloonsActive: Boolean(currentConsole.arenaBalloonsActive),
          kineticWaveActive: Boolean(currentConsole.kineticWaveActive),
        },
      };
    case 'camera':
      return {
        id,
        timeSec: t,
        durationSec: 3.0,
        track: 'camera',
        action: 'console_patch',
        label: `Cam: ${currentConsole.activeCamPreset ?? 'front'}`,
        color,
        consolePatch: {
          activeCamPreset: currentConsole.activeCamPreset ?? 'front',
          cinemaOrbit: Boolean(currentConsole.cinemaOrbit),
          bassShakeEnabled: Boolean(currentConsole.bassShakeEnabled),
        },
      };
    case 'master':
    default:
      return {
        id,
        timeSec: t,
        durationSec: 4.0,
        track: 'master',
        action: 'console_patch',
        label:
          language === 'ar'
            ? 'ماستر / DMX'
            : language === 'fr'
            ? 'Master / DMX'
            : language === 'de'
            ? 'Master / DMX'
            : 'Master Look',
        color,
        fadeSec: 1.0,
        consolePatch: {
          masterPower: true,
          masterDimmer: currentConsole.masterDimmer,
          hazeDensity: currentConsole.hazeDensity,
          bloomStrength: currentConsole.bloomStrength,
          bpm: currentConsole.bpm,
          dmxGroups: { ...currentConsole.dmxGroups },
        },
      };
  }
}

export function sortTimelineCues(cues: readonly TimelineCue[]): TimelineCue[] {
  return [...cues].sort((a, b) => a.timeSec - b.timeSec || a.id.localeCompare(b.id));
}

export function splitTimelineCueAtPlayhead(
  cue: TimelineCue,
  playheadSec: number
): [TimelineCue, TimelineCue] | null {
  const dur = Math.max(MIN_CUE_DURATION_SEC * 2, cue.durationSec ?? 2.5);
  const splitAt = Math.round(playheadSec * 100) / 100;
  if (
    splitAt <= cue.timeSec + MIN_CUE_DURATION_SEC - 0.01 ||
    splitAt >= cue.timeSec + dur - (MIN_CUE_DURATION_SEC - 0.01)
  ) {
    return null;
  }
  const leftDur = Math.round((splitAt - cue.timeSec) * 100) / 100;
  const rightDur = Math.round((cue.timeSec + dur - splitAt) * 100) / 100;
  const left: TimelineCue = {
    ...cue,
    durationSec: leftDur,
    consolePatch: cue.consolePatch ? { ...cue.consolePatch } : undefined,
  };
  const right: TimelineCue = {
    ...cue,
    id: `${cue.id}-sp-${Math.random().toString(36).slice(2, 6)}`,
    timeSec: splitAt,
    durationSec: rightDur,
    label: cue.label.endsWith(' (2)') ? cue.label : `${cue.label.slice(0, 27)} (2)`,
    triggerFireworks: undefined,
    triggerStreamers: undefined,
    triggerHeavyDrop: undefined,
    consolePatch: cue.consolePatch ? { ...cue.consolePatch } : undefined,
  };
  return [left, right];
}

export type CueSelectionScope =
  | 'all'
  | 'lasers'
  | 'lights'
  | 'pyro'
  | 'led'
  | 'crowd'
  | 'camera'
  | 'master'
  | { trackId: TimelineTrackId }
  | { blockId: string };

export function filterCueIdsByScope(
  show: TimecodeShow,
  stageTracks: readonly StageTimecodeTrack[],
  scope: CueSelectionScope
): string[] {
  if (scope === 'all') {
    return show.cues.map((c) => c.id);
  }
  if (typeof scope === 'object') {
    if ('blockId' in scope) {
      return show.cues.filter((c) => c.targetBlockId === scope.blockId).map((c) => c.id);
    }
    return show.cues.filter((c) => c.track === scope.trackId).map((c) => c.id);
  }

  const blockCatMap = new Map<string, StageFxCategory>();
  for (const st of stageTracks) {
    if (st.blockId) blockCatMap.set(st.blockId, st.fxCategory);
  }

  return show.cues
    .filter((cue) => {
      const cat = cue.targetBlockId ? blockCatMap.get(cue.targetBlockId) : undefined;
      switch (scope) {
        case 'lasers':
          return cat === 'laser' || cue.track === 'lasers';
        case 'lights':
          return cat === 'light' || cue.track === 'lighting';
        case 'pyro':
          return cat === 'pyro' || cue.track === 'fx';
        case 'led':
          return cat === 'led' || cue.track === 'led';
        case 'crowd':
          return cat === 'crowd' || cue.track === 'crowd';
        case 'camera':
          return cue.track === 'camera';
        case 'master':
          return cue.track === 'master';
        default:
          return false;
      }
    })
    .map((c) => c.id);
}

export function batchPatchTimelineCues(
  show: TimecodeShow,
  cueIds: readonly string[],
  updater: (cue: TimelineCue, index: number) => TimelineCue
): TimecodeShow {
  const idSet = new Set(cueIds);
  if (idSet.size === 0) return show;
  const lockedSet = new Set(show.lockedTracks ?? []);
  let maxDuration = show.durationSec;
  let seqIdx = 0;

  const updated = show.cues.map((cue) => {
    if (!idSet.has(cue.id)) return cue;
    if (lockedSet.has(cue.track)) return cue;
    const raw = updater(cue, seqIdx++);
    const timeSec = Math.max(
      0,
      Math.min(MAX_SHOW_DURATION_SEC - MIN_CUE_DURATION_SEC, Math.round(raw.timeSec * 100) / 100)
    );
    const durationSec = clampCueDurationSec(raw.durationSec ?? cue.durationSec ?? 2.5);
    maxDuration = computeAutoExpandedShowDuration(maxDuration, timeSec, durationSec);
    return {
      ...raw,
      timeSec,
      durationSec,
    };
  });

  return {
    ...show,
    durationSec: maxDuration,
    cues: sortTimelineCues(updated),
  };
}

export function generateChaseStaggerStarts(
  show: TimecodeShow,
  cueIds: readonly string[],
  anchorStartSec: number,
  stepSec: number,
  reverse = false,
  stageTracks: readonly StageTimecodeTrack[] = []
): TimecodeShow {
  const idSet = new Set(cueIds);
  if (idSet.size <= 1) return show;
  const lockedSet = new Set(show.lockedTracks ?? []);

  const trackRank = new Map<string, number>();
  stageTracks.forEach((st, idx) => {
    if (st.blockId) trackRank.set(st.blockId, idx);
  });

  const targets = show.cues
    .filter((c) => idSet.has(c.id) && !lockedSet.has(c.track))
    .sort((a, b) => {
      const ra = a.targetBlockId ? (trackRank.get(a.targetBlockId) ?? 9999) : 9999;
      const rb = b.targetBlockId ? (trackRank.get(b.targetBlockId) ?? 9999) : 9999;
      if (ra !== rb) return ra - rb;
      return a.timeSec - b.timeSec || a.id.localeCompare(b.id);
    });

  if (targets.length === 0) return show;
  const ordered = reverse ? [...targets].reverse() : targets;
  const startBase = Math.max(0, Math.round(anchorStartSec * 100) / 100);
  const safeStep = Math.max(0, Math.min(30, stepSec));

  const newStarts = new Map<string, number>();
  ordered.forEach((cue, idx) => {
    newStarts.set(cue.id, Math.round((startBase + idx * safeStep) * 100) / 100);
  });

  return batchPatchTimelineCues(show, cueIds, (cue) => {
    const nextStart = newStarts.get(cue.id);
    return nextStart === undefined ? cue : { ...cue, timeSec: nextStart };
  });
}

export function createBatchClipsForTracks(
  show: TimecodeShow,
  targetTracks: readonly StageTimecodeTrack[],
  startSec: number,
  durationSec: number,
  currentConsole: ConsoleState,
  currentLedUseMedia: boolean,
  language: 'en' | 'fr' | 'de' | 'ar' = 'en',
  options?: { staggerStepSec?: number; pieceFxOverride?: PieceFxConfig }
): { show: TimecodeShow; createdIds: string[] } {
  const lockedSet = new Set(show.lockedTracks ?? []);
  const eligible = targetTracks.filter((tr) => !lockedSet.has(tr.trackId));
  if (eligible.length === 0) {
    return { show, createdIds: [] };
  }

  const safeDur = clampCueDurationSec(durationSec);
  const stagger = Math.max(0, options?.staggerStepSec ?? 0);
  const createdIds: string[] = [];
  const createdCues: TimelineCue[] = [];
  let maxDuration = show.durationSec;

  eligible.forEach((tr, idx) => {
    const t = Math.max(0, Math.round((startSec + idx * stagger) * 100) / 100);
    const baseCue = createClipForStageTrack(
      tr,
      t,
      currentConsole,
      currentLedUseMedia,
      language,
      options?.pieceFxOverride
    );
    const uniqueId = `${baseCue.id}-b${idx}`;
    const finalized: TimelineCue = {
      ...baseCue,
      id: uniqueId,
      timeSec: t,
      durationSec: safeDur,
    };
    createdIds.push(uniqueId);
    createdCues.push(finalized);
    maxDuration = computeAutoExpandedShowDuration(maxDuration, t, safeDur);
  });

  return {
    show: {
      ...show,
      durationSec: maxDuration,
      cues: sortTimelineCues([...show.cues, ...createdCues]),
    },
    createdIds,
  };
}

export function duplicateOrPasteTimelineCues(
  show: TimecodeShow,
  sourceCues: readonly TimelineCue[],
  targetAnchorSec?: number
): { show: TimecodeShow; createdIds: string[] } {
  if (sourceCues.length === 0) return { show, createdIds: [] };
  const lockedSet = new Set(show.lockedTracks ?? []);
  const unlocked = sourceCues.filter((c) => !lockedSet.has(c.track));
  if (unlocked.length === 0) return { show, createdIds: [] };

  let minStart = Infinity;
  for (const c of unlocked) {
    if (c.timeSec < minStart) minStart = c.timeSec;
  }
  const offset =
    targetAnchorSec !== undefined
      ? Math.max(0, targetAnchorSec) - minStart
      : 0.5;

  let maxDuration = show.durationSec;
  const createdIds: string[] = [];
  const clones: TimelineCue[] = unlocked.map((c, idx) => {
    const newId = `tc-${Date.now().toString(36)}-${idx}-${Math.random().toString(36).slice(2, 5)}`;
    const nextStart = Math.max(
      0,
      Math.min(MAX_SHOW_DURATION_SEC - MIN_CUE_DURATION_SEC, Math.round((c.timeSec + offset) * 100) / 100)
    );
    const dur = clampCueDurationSec(c.durationSec ?? 2.5);
    maxDuration = computeAutoExpandedShowDuration(maxDuration, nextStart, dur);
    createdIds.push(newId);
    return {
      ...c,
      id: newId,
      timeSec: nextStart,
      durationSec: dur,
      pieceFx: c.pieceFx ? { ...c.pieceFx } : undefined,
      consolePatch: c.consolePatch ? { ...c.consolePatch } : undefined,
    };
  });

  return {
    show: {
      ...show,
      durationSec: maxDuration,
      cues: sortTimelineCues([...show.cues, ...clones]),
    },
    createdIds,
  };
}

const MOMENTARY_SPAN_FIELDS = [
  'flamesBurst',
  'flameCannonHold',
  'cryoBurst',
  'sparksBurst',
  'manualStrobeHold',
  'manualBlinderHold',
  'laserOverdriveHold',
] as const;

export function isTrackActiveInShow(
  show: Pick<TimecodeShow, 'mutedTracks' | 'soloTracks'>,
  trackId: TimelineTrackId
): boolean {
  const solo = show.soloTracks ?? [];
  if (solo.length > 0) {
    return solo.includes(trackId);
  }
  const muted = show.mutedTracks ?? [];
  return !muted.includes(trackId);
}

export function isTrackLockedInShow(
  show: Pick<TimecodeShow, 'lockedTracks'>,
  trackId: TimelineTrackId
): boolean {
  return Boolean(show.lockedTracks?.includes(trackId));
}

export function getCueZoneKey(cue: Pick<TimelineCue, 'targetBlockId' | 'track'>): string {
  return cue.targetBlockId ? cue.targetBlockId : `zone:${cue.track}`;
}

export function isZoneMutedInShow(
  show: Pick<TimecodeShow, 'mutedZoneKeys'>,
  zoneKey: string
): boolean {
  return Boolean(show.mutedZoneKeys?.includes(zoneKey));
}

export function buildDisplayTimecodeTracks(
  stageTracks: readonly StageTimecodeTrack[],
  cues: readonly TimelineCue[]
): StageTimecodeTrack[] {
  const blockIdsOnStage = new Set<string>();
  const categoriesWithPlacedFixtures = new Set<TimelineTrackId>();
  for (const tr of stageTracks) {
    if (tr.blockId) {
      blockIdsOnStage.add(tr.blockId);
      categoriesWithPlacedFixtures.add(tr.trackId);
    }
  }

  const globalCategoriesNeeded = new Set<TimelineTrackId>();
  for (const cue of cues) {
    if (cue.track === 'camera' || cue.track === 'master') continue;
    if (!cue.targetBlockId || !blockIdsOnStage.has(cue.targetBlockId)) {
      globalCategoriesNeeded.add(cue.track);
    }
  }

  // Always offer Lasers & Lighting lanes when no fixtures of that class are placed yet
  // so the console feels immediately usable as a dedicated Pangolin BEYOND controller.
  if (!categoriesWithPlacedFixtures.has('lasers')) globalCategoriesNeeded.add('lasers');
  if (!categoriesWithPlacedFixtures.has('lighting')) globalCategoriesNeeded.add('lighting');

  const orderedCategories: TimelineTrackId[] = ['lasers', 'lighting', 'led', 'fx', 'crowd'];
  const shortByTrack: Record<TimelineTrackId, string> = {
    lasers: 'LSR',
    lighting: 'LGT',
    led: 'LED',
    fx: 'FX',
    crowd: 'CRD',
    camera: 'CAM',
    master: 'MST',
  };

  const placedTracks = stageTracks.filter((tr) => !tr.isSystemTrack);
  const systemTracks = stageTracks.filter((tr) => tr.isSystemTrack);
  const existingKeys = new Set(stageTracks.map((tr) => tr.key));

  const channelTracks: StageTimecodeTrack[] = [];
  for (const catId of orderedCategories) {
    if (!globalCategoriesNeeded.has(catId)) continue;
    const key = `zone:${catId}`;
    if (existingKeys.has(key)) continue;
    const meta = TIMELINE_TRACKS.find((t) => t.id === catId);
    if (!meta) continue;
    channelTracks.push({
      key,
      trackId: catId,
      fxCategory: getStageFxCategoryForTrack(catId),
      label: meta.label,
      shortLabel: shortByTrack[catId],
      accent: meta.accent,
      isSystemTrack: false,
    });
  }

  // Interleave placed fixture rows with their channel rows ordered by category
  const orderWeight: Record<TimelineTrackId, number> = {
    lasers: 0,
    lighting: 1,
    fx: 2,
    led: 3,
    crowd: 4,
    camera: 5,
    master: 6,
  };
  const mergedNonSystem = [...placedTracks, ...channelTracks].sort((a, b) => {
    const wa = orderWeight[a.trackId] ?? 9;
    const wb = orderWeight[b.trackId] ?? 9;
    if (wa !== wb) return wa - wb;
    // Keep placed fixture tracks directly above any fallback channel track of the same class
    if (Boolean(a.blockId) !== Boolean(b.blockId)) return a.blockId ? -1 : 1;
    return 0;
  });

  return [...mergedNonSystem, ...systemTracks];
}

export function evaluateActiveTimelineStateAtTime(
  show: TimecodeShow,
  timeSec: number,
  baseConsole: ConsoleState
): { patch: Partial<ConsoleState>; ledUseMedia?: boolean } {
  const ordered = sortTimelineCues(show.cues);
  const patch: Partial<ConsoleState> = {
    flamesBurst: false,
    flameCannonHold: false,
    cryoBurst: false,
    sparksBurst: false,
    manualStrobeHold: false,
    manualBlinderHold: false,
    laserOverdriveHold: false,
  };
  let nextActiveGroups = { ...baseConsole.activeGroups };
  let touchedActiveGroups = false;
  let nextDmxGroups = { ...baseConsole.dmxGroups };
  let touchedDmxGroups = false;
  let ledUseMedia: boolean | undefined;

  for (const cue of ordered) {
    if (cue.targetBlockId) continue; // Per-piece clips are evaluated strictly within their span below
    if (!isTrackActiveInShow(show, cue.track)) continue;
    if (isZoneMutedInShow(show, getCueZoneKey(cue))) continue;
    if (cue.timeSec > timeSec + 0.001) continue;
    const dur = Math.max(MIN_CUE_DURATION_SEC, cue.durationSec ?? 2.5);
    const inActiveSpan = timeSec >= cue.timeSec - 0.001 && timeSec < cue.timeSec + dur;
    const eff = resolveEffectiveConsolePatchForCue(cue);

    for (const [k, v] of Object.entries(eff) as [keyof ConsoleState, ConsoleState[keyof ConsoleState]][]) {
      if (v === undefined) continue;
      if ((MOMENTARY_SPAN_FIELDS as readonly string[]).includes(k as string)) {
        if (inActiveSpan && v === true) {
          (patch as Record<string, unknown>)[k as string] = true;
        }
        continue;
      }
      if (k === 'activeGroups' && typeof v === 'object' && v !== null) {
        nextActiveGroups = { ...nextActiveGroups, ...v };
        touchedActiveGroups = true;
        continue;
      }
      if (k === 'dmxGroups' && typeof v === 'object' && v !== null && !Array.isArray(v)) {
        nextDmxGroups = { ...nextDmxGroups, ...(v as Record<string, boolean>) };
        touchedDmxGroups = true;
        continue;
      }
      (patch as Record<string, unknown>)[k as string] = v;
    }

    if (cue.ledUseMedia !== undefined) {
      ledUseMedia = cue.ledUseMedia;
    }
  }

  if (touchedActiveGroups) patch.activeGroups = nextActiveGroups;
  if (touchedDmxGroups) patch.dmxGroups = nextDmxGroups;
  return { patch, ledUseMedia };
}

/**
 * Evaluates full Timecode state at `timeSec`, combining global/macro cues with
 * strict span-bound per-fixture automation (`targetBlockId` + `pieceFx`).
 * Any placed fixture that owns timeline clips automatically shuts OFF outside its clip windows
 * — no separate trailing OFF cue required.
 */
export function evaluateTimecodeFrameAtTime(
  show: TimecodeShow,
  timeSec: number,
  baseConsole: ConsoleState,
  blocks: readonly VoxelBlock[] = []
): {
  patch: Partial<ConsoleState>;
  blockFxOverrides: Record<string, PieceFxConfig>;
  ledUseMedia?: boolean;
} {
  const { patch, ledUseMedia: baseLedUseMedia } = evaluateActiveTimelineStateAtTime(
    show,
    timeSec,
    baseConsole
  );
  let ledUseMedia = baseLedUseMedia;

  const ordered = sortTimelineCues(show.cues);
  const managedBlockIds = new Set<string>();
  const blockById = new Map<string, VoxelBlock>();
  for (const b of blocks) {
    blockById.set(b.id, b);
  }
  for (const cue of ordered) {
    if (cue.targetBlockId) {
      managedBlockIds.add(cue.targetBlockId);
    }
  }

  const isPyroBlockType = (type: VoxelBlock['type'] | undefined) =>
    type === 'flame_jet' ||
    type === 'flame_cannon' ||
    type === 'cryo_jet' ||
    type === 'aurora_cryo_gantry' ||
    type === 'co2_cryo_bazooka' ||
    type === 'spark_fountain' ||
    type === 'plasma_spark_wheel';

  const globalFlameActive = Boolean(patch.flameCannonHold || patch.flamesBurst);
  const blockFxOverrides: Record<string, PieceFxConfig> = {};
  for (const bid of managedBlockIds) {
    const blk = blockById.get(bid);
    if (globalFlameActive && blk && (blk.type === 'flame_cannon' || blk.type === 'flame_jet')) {
      continue;
    }
    blockFxOverrides[bid] = { enabled: false };
  }

  let anyBlockActive = false;
  for (const cue of ordered) {
    if (!cue.targetBlockId) continue;
    if (!isTrackActiveInShow(show, cue.track)) continue;
    if (isZoneMutedInShow(show, cue.targetBlockId)) continue;
    const dur = Math.max(MIN_CUE_DURATION_SEC, cue.durationSec ?? 2.5);
    if (timeSec < cue.timeSec - 0.001 || timeSec >= cue.timeSec + dur - 0.0005) {
      continue;
    }
    const pieceCfg: PieceFxConfig = {
      enabled: true,
      ...(cue.pieceFx ?? {}),
    };
    const elapsed = Math.max(0, timeSec - cue.timeSec);
    const remaining = Math.max(0, cue.timeSec + dur - timeSec);
    const fadeInDur = Math.max(0, cue.fadeSec ?? 0);
    const fadeOutDur = Math.max(0, cue.fadeOutSec ?? 0);
    const fadeInFactor = fadeInDur > 0.001 ? Math.min(1, elapsed / fadeInDur) : 1;
    const fadeOutFactor = fadeOutDur > 0.001 ? Math.min(1, remaining / fadeOutDur) : 1;
    const envFactor = Math.max(0, Math.min(1, fadeInFactor * fadeOutFactor));
    if (envFactor < 0.999) {
      pieceCfg.intensityMul = Math.round((pieceCfg.intensityMul ?? 1) * envFactor * 1000) / 1000;
    }
    if (pieceCfg.laserPattern === 'blackout' || pieceCfg.lightMode === 'off' || pieceCfg.pyroMode === 'off') {
      pieceCfg.enabled = false;
    }
    blockFxOverrides[cue.targetBlockId] = pieceCfg;
    if (pieceCfg.enabled !== false) {
      anyBlockActive = true;
      const blk = blockById.get(cue.targetBlockId);
      const isPyroCue =
        isPyroBlockType(blk?.type) ||
        (!blk && cue.track === 'fx' && !cue.triggerFireworks && !cue.triggerStreamers);
      if (isPyroCue) {
        if (!pieceCfg.pyroMode || pieceCfg.pyroMode === 'inherit') {
          pieceCfg.pyroMode = 'active';
        }
        blockFxOverrides[cue.targetBlockId] = pieceCfg;
      }
    }
    if (cue.ledUseMedia !== undefined) {
      ledUseMedia = cue.ledUseMedia;
    }
  }

  if (anyBlockActive && patch.masterPower === undefined) {
    patch.masterPower = true;
  }
  patch.blockFxOverrides = blockFxOverrides;

  return { patch, blockFxOverrides, ledUseMedia };
}

export function snapTimeToBeat(sec: number, bpm: number, subdivision = 1): number {
  const safeSec = Math.max(0, sec);
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  const beatDur = 60 / safeBpm / Math.max(0.25, subdivision);
  return Math.round(Math.round(safeSec / beatDur) * beatDur * 100) / 100;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  const whole = Math.floor(rem);
  const tenths = Math.floor((rem - whole) * 10);
  return `${mins < 10 ? '0' : ''}${mins}:${whole < 10 ? '0' : ''}${whole}.${tenths}`;
}

export function formatSmpteTimecode(sec: number, fps = 30): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalFrames = Math.floor(safe * fps + 1e-6);
  const f = totalFrames % fps;
  const totalSecs = Math.floor(totalFrames / fps);
  const s = totalSecs % 60;
  const totalMins = Math.floor(totalSecs / 60);
  const m = totalMins % 60;
  const h = Math.floor(totalMins / 60);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${pad(h)}:${pad(m)}:${pad(s)}:${pad(f)}`;
}

export function formatMusicalBeatTime(sec: number, bpm = 128): string {
  const safeSec = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  const beatsTotal = (safeSec * safeBpm) / 60;
  const bar = Math.floor(beatsTotal / 4) + 1;
  const beatInBar = (Math.floor(beatsTotal) % 4) + 1;
  const sub = Math.floor((beatsTotal - Math.floor(beatsTotal)) * 4) + 1;
  const barStr = bar < 10 ? `00${bar}` : bar < 100 ? `0${bar}` : String(bar);
  return `${barStr}.${beatInBar}.${sub}`;
}

export function getBeatGridMarks(
  durationSec: number,
  bpm = 128,
  zoom = 1
): { bars: Array<{ sec: number; barNum: number }>; beats: number[] } {
  const safeDur = Math.max(4, durationSec);
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  const beatDur = 60 / safeBpm;
  const barDur = beatDur * 4;
  const bars: Array<{ sec: number; barNum: number }> = [];
  const beats: number[] = [];

  const barStep = zoom >= 1.5 ? 1 : safeDur <= 48 ? 1 : 2;
  let barIdx = 0;
  for (let t = 0; t <= safeDur + 0.001; t += barDur) {
    barIdx += 1;
    if ((barIdx - 1) % barStep === 0) {
      bars.push({ sec: Math.round(t * 1000) / 1000, barNum: barIdx });
    }
    if (zoom >= 1.5) {
      for (let b = 1; b < 4; b++) {
        const bt = t + b * beatDur;
        if (bt < safeDur) beats.push(Math.round(bt * 1000) / 1000);
      }
    }
  }
  return { bars, beats };
}

/**
 * Returns cues strictly within (prevTime, currTime] when advancing forward.
 * When starting exactly at t = 0 (`prevTime < 0`), includes cues at `timeSec === 0`.
 * Ignores huge backward/forward manual scrubs (> maxStepSec) unless prevTime < 0.
 */
export function findTriggeredCuesInStep(
  cues: readonly TimelineCue[],
  prevTime: number,
  currTime: number,
  maxStepSec = 1.5
): TimelineCue[] {
  if (!Number.isFinite(currTime) || currTime < prevTime) return [];
  if (prevTime >= 0 && currTime - prevTime > maxStepSec) return [];

  const hit: TimelineCue[] = [];
  for (const cue of cues) {
    if (prevTime < 0) {
      if (cue.timeSec >= 0 && cue.timeSec <= currTime) hit.push(cue);
    } else if (cue.timeSec > prevTime && cue.timeSec <= currTime) {
      hit.push(cue);
    }
  }
  return sortTimelineCues(hit);
}

export function buildPresetFestivalIntroShow(): TimecodeShow {
  return {
    v: 1,
    name: 'Mainstage Festival Intro (32s)',
    bpm: 128,
    durationSec: 32,
    mutedTracks: [],
    soloTracks: [],
    lockedTracks: [],
    markers: [
      { id: 'mk-intro', timeSec: 0, label: 'INTRO', color: '#34d399' },
      { id: 'mk-build', timeSec: 12, label: 'BUILD', color: '#f59e0b' },
      { id: 'mk-drop', timeSec: 16, label: 'HEAVY DROP', color: '#f43f5e' },
      { id: 'mk-finale', timeSec: 24, label: 'FINALE', color: '#a78bfa' },
    ],
    cues: sortTimelineCues([
      { id: 'c1', timeSec: 0, durationSec: 2.5, track: 'master', action: 'power_on', label: 'POWER ON', color: '#10b981', fadeSec: 1.5 },
      { id: 'c2', timeSec: 0, durationSec: 6.0, track: 'lighting', action: 'color_palette', label: 'Cyan Ice', color: '#06b6d4', value: 'cyan', fadeSec: 1.5 },
      { id: 'c3', timeSec: 0.2, durationSec: 6.0, track: 'camera', action: 'camera', label: 'Cam: Angle', color: '#818cf8', value: 'angle' },
      { id: 'c4', timeSec: 2, durationSec: 6.0, track: 'lasers', action: 'laser_pattern', label: 'Liquid Sky', color: '#34d399', value: 'liquid_sky' },
      { id: 'c5', timeSec: 4, durationSec: 8.0, track: 'crowd', action: 'wristbands', label: 'Bands: Wave', color: '#2dd4bf', value: 'wave' },
      { id: 'c6', timeSec: 6, durationSec: 5.5, track: 'lighting', action: 'gobo', label: 'Star Gobos', color: '#38bdf8', value: 'star' },
      { id: 'c7', timeSec: 8, durationSec: 6.5, track: 'camera', action: 'camera', label: 'Cam: Front', color: '#a78bfa', value: 'front' },
      { id: 'c8', timeSec: 10, durationSec: 5.0, track: 'lasers', action: 'laser_pattern', label: '3D Tunnel', color: '#0ea5e9', value: 'tunnel' },
      { id: 'c9', timeSec: 12, durationSec: 2.5, track: 'lighting', action: 'strobe_on', label: 'Build Strobe', color: '#f8fafc' },
      { id: 'c10', timeSec: 14.5, durationSec: 1.0, track: 'lighting', action: 'strobe_off', label: 'Strobe Cut', color: '#64748b' },
      { id: 'c11', timeSec: 15, durationSec: 1.0, track: 'master', action: 'blackout', label: 'Pre-Drop Cut', color: '#ef4444' },
      { id: 'c12', timeSec: 16, durationSec: 4.0, track: 'master', action: 'power_on', label: 'DROP HIT!', color: '#10b981', fadeSec: 0 },
      { id: 'c13', timeSec: 16, durationSec: 6.0, track: 'lighting', action: 'color_palette', label: 'Fire Gold', color: '#f59e0b', value: 'amber' },
      { id: 'c14', timeSec: 16, durationSec: 6.0, track: 'lasers', action: 'laser_pattern', label: 'Prism Star', color: '#f472b6', value: 'prism_starburst' },
      { id: 'c15', timeSec: 16, durationSec: 2.0, track: 'fx', action: 'fireworks', label: 'Fireworks', color: '#fbbf24' },
      { id: 'c16', timeSec: 16.2, durationSec: 2.0, track: 'fx', action: 'pyro_burst', label: 'Flame Jets', color: '#f97316' },
      { id: 'c17', timeSec: 16.4, durationSec: 2.0, track: 'fx', action: 'streamers', label: 'Streamers', color: '#f43f5e' },
      { id: 'c18', timeSec: 16.5, durationSec: 6.0, track: 'camera', action: 'camera', label: 'Cam: Rail POV', color: '#c084fc', value: 'crowd_pov' },
      { id: 'c19', timeSec: 20, durationSec: 8.0, track: 'fx', action: 'waterfall_on', label: 'Waterfall Pyro', color: '#fde047' },
      { id: 'c20', timeSec: 22, durationSec: 2.0, track: 'fx', action: 'cryo_burst', label: 'CO2 Cryo', color: '#7dd3fc' },
      { id: 'c21', timeSec: 24, durationSec: 6.0, track: 'lighting', action: 'color_palette', label: 'Neon Pink', color: '#ec4899', value: 'magenta', fadeSec: 1.0 },
      { id: 'c22', timeSec: 24, durationSec: 6.0, track: 'lasers', action: 'laser_pattern', label: 'Kaleidoscope', color: '#c084fc', value: 'kaleidoscope' },
      { id: 'c23', timeSec: 24, durationSec: 6.0, track: 'crowd', action: 'balloons_on', label: 'Arena Balloons', color: '#38bdf8' },
      { id: 'c24', timeSec: 24.5, durationSec: 6.0, track: 'camera', action: 'camera', label: 'Cam: Top', color: '#6366f1', value: 'top' },
      { id: 'c25', timeSec: 28, durationSec: 2.0, track: 'fx', action: 'fireworks', label: 'Finale Salvo', color: '#fbbf24' },
      { id: 'c26', timeSec: 30, durationSec: 1.5, track: 'fx', action: 'waterfall_off', label: 'Waterfall OFF', color: '#64748b' },
    ]),
  };
}

export function generateSyntheticWaveformBars(barCount: number, bpm = 128, durationSec = 32): number[] {
  const count = Math.max(16, Math.min(256, Math.round(barCount)));
  const bars: number[] = [];
  const beatDur = 60 / Math.max(40, bpm);
  for (let i = 0; i < count; i++) {
    const t = (i / count) * durationSec;
    const beatPhase = (t % beatDur) / beatDur;
    const kick = Math.exp(-beatPhase * 5.2) * 0.55;
    const section = t >= durationSec * 0.48 && t <= durationSec * 0.9 ? 0.36 : 0.16;
    const dip = t >= durationSec * 0.44 && t < durationSec * 0.48 ? 0.12 : 1.0;
    const shimmer = (Math.sin(i * 1.93) * 0.5 + 0.5) * 0.18;
    bars.push(Math.max(0.08, Math.min(1, (kick + section + shimmer) * dip)));
  }
  return bars;
}

export function extractWaveformPeaksFromChannel(
  channelData: Float32Array,
  barCount = 140
): number[] {
  const count = Math.max(16, Math.min(256, Math.round(barCount)));
  if (!channelData.length) return generateSyntheticWaveformBars(count);
  const blockSize = Math.max(1, Math.floor(channelData.length / count));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < count; i++) {
    const start = i * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    const step = Math.max(1, Math.floor((end - start) / 64));
    let peak = 0;
    for (let j = start; j < end; j += step) {
      const a = Math.abs(channelData[j]);
      if (a > peak) peak = a;
    }
    if (peak > maxPeak) maxPeak = peak;
    peaks.push(peak);
  }
  return peaks.map((p) => Math.max(0.06, Math.min(1, p / maxPeak)));
}

const ALLOWED_PATCH_KEYS = new Set<string>([
  'masterPower',
  'activeGroups',
  'dmxGroups',
  'laserPattern',
  'movementPreset',
  'masterDimmer',
  'manualTiltHeight',
  'beamSpread',
  'patternRotate',
  'movementSpeed',
  'hazeDensity',
  'bpm',
  'bloomStrength',
  'beamZoom',
  'ivlCurtainTilt',
  'ledBrightness',
  'colorPalette',
  'customColor',
  'secondaryCustomColor',
  'dualColorSplit',
  'rainbowSpeed',
  'laserColorPalette',
  'laserDualSplit',
  'lightColorPalette',
  'ledColorPalette',
  'logoLasText',
  'moverPanOffset',
  'moverTiltOffset',
  'manualTiltHold',
  'verticalSweep',
  'horizontalPanScan',
  'beamTwist',
  'prismGobo',
  'chopShutter',
  'cinemaOrbit',
  'laserOverdriveHold',
  'manualBlinderHold',
  'manualStrobeHold',
  'cryoBurst',
  'sparksBurst',
  'flamesBurst',
  'flameCannonHold',
  'megaSmokeActive',
  'fakeoutHold',
  'bassShakeEnabled',
  'ledBrandBanner',
  'activeCamPreset',
  'tiltBeatAutoActive',
  'tiltBeatBpm',
  'wristbandMode',
  'goboPattern',
  'waterfallPyroActive',
  'arenaBalloonsActive',
  'kineticWaveActive',
]);

function sanitizeConsolePatch(raw: unknown): Partial<ConsoleState> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!ALLOWED_PATCH_KEYS.has(k)) continue;
    if (
      typeof v === 'boolean' ||
      typeof v === 'number' ||
      typeof v === 'string' ||
      (typeof v === 'object' && v !== null && !Array.isArray(v))
    ) {
      if (typeof v === 'number' && !Number.isFinite(v)) continue;
      out[k] = typeof v === 'string' ? v.slice(0, 48) : v;
    }
  }
  return Object.keys(out).length > 0 ? (out as Partial<ConsoleState>) : undefined;
}

export function parseTimecodeShowJson(raw: string): TimecodeShow | null {
  try {
    const parsed = JSON.parse(raw) as Partial<TimecodeShow>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.cues)) return null;
    const durationSec = Math.max(8, Math.min(MAX_SHOW_DURATION_SEC, Number(parsed.durationSec) || 60));
    const bpm = Math.max(40, Math.min(240, Number(parsed.bpm) || 128));
    const validTracks = new Set<TimelineTrackId>([
      'master',
      'lasers',
      'lighting',
      'led',
      'fx',
      'crowd',
      'camera',
    ]);
    const cues: TimelineCue[] = [];
    for (let i = 0; i < parsed.cues.length; i++) {
      const c = parsed.cues[i];
      if (!c || typeof c.action !== 'string' || !Number.isFinite(c.timeSec)) continue;
      const track: TimelineTrackId = validTracks.has(c.track) ? c.track : 'lighting';
      const consolePatch = sanitizeConsolePatch(c.consolePatch);
      const pieceFx = sanitizePieceFxPatch(c.pieceFx);
      cues.push({
        id: typeof c.id === 'string' && c.id ? c.id : `cue-${i}`,
        timeSec: Math.max(0, Math.min(durationSec, Math.round(c.timeSec * 100) / 100)),
        durationSec:
          Number.isFinite(c.durationSec)
            ? clampCueDurationSec(Number(c.durationSec))
            : undefined,
        track,
        action: c.action as TimelineCueAction,
        label: typeof c.label === 'string' && c.label.trim() ? c.label.trim().slice(0, 32) : c.action,
        color: typeof c.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.color) ? c.color : '#22d3ee',
        value: typeof c.value === 'string' ? c.value.slice(0, 32) : undefined,
        fadeSec: Number.isFinite(c.fadeSec) ? Math.max(0, Math.min(10, Number(c.fadeSec))) : undefined,
        fadeOutSec: Number.isFinite(c.fadeOutSec) ? Math.max(0, Math.min(10, Number(c.fadeOutSec))) : undefined,
        targetBlockId: typeof c.targetBlockId === 'string' && c.targetBlockId.trim() ? c.targetBlockId.trim().slice(0, 64) : undefined,
        pieceFx,
        consolePatch,
        ledUseMedia: typeof c.ledUseMedia === 'boolean' ? c.ledUseMedia : undefined,
        triggerFireworks: c.triggerFireworks === true ? true : undefined,
        triggerStreamers: c.triggerStreamers === true ? true : undefined,
        triggerHeavyDrop: c.triggerHeavyDrop === true ? true : undefined,
      });
    }
    const filterTracks = (raw: unknown): TimelineTrackId[] | undefined => {
      if (!Array.isArray(raw)) return undefined;
      const list = raw.filter((t): t is TimelineTrackId => typeof t === 'string' && validTracks.has(t as TimelineTrackId));
      return list.length > 0 ? Array.from(new Set(list)) : undefined;
    };
    const markers: TimelineMarker[] | undefined = Array.isArray(parsed.markers)
      ? parsed.markers
          .filter((m): m is TimelineMarker => Boolean(m && Number.isFinite(m.timeSec) && typeof m.label === 'string'))
          .map((m, idx) => ({
            id: typeof m.id === 'string' && m.id ? m.id : `mk-${idx}`,
            timeSec: Math.max(0, Math.min(durationSec, Math.round(m.timeSec * 100) / 100)),
            label: m.label.trim().slice(0, 20) || `M${idx + 1}`,
            color: typeof m.color === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(m.color) ? m.color : '#22d3ee',
          }))
          .sort((a, b) => a.timeSec - b.timeSec)
      : undefined;

    const mutedZoneKeys = Array.isArray(parsed.mutedZoneKeys)
      ? Array.from(
          new Set(
            parsed.mutedZoneKeys.filter(
              (k): k is string => typeof k === 'string' && k.trim().length > 0 && k.length <= 128
            )
          )
        )
      : undefined;

    const rawLoopStart =
      typeof parsed.loopStartSec === 'number' && Number.isFinite(parsed.loopStartSec)
        ? Math.max(0, Math.min(durationSec - 0.5, Math.round(parsed.loopStartSec * 100) / 100))
        : undefined;
    const rawLoopEnd =
      typeof parsed.loopEndSec === 'number' && Number.isFinite(parsed.loopEndSec)
        ? Math.max((rawLoopStart ?? 0) + 0.5, Math.min(durationSec, Math.round(parsed.loopEndSec * 100) / 100))
        : undefined;

    return {
      v: 1,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 64) : 'Custom Show',
      bpm,
      durationSec,
      cues: sortTimelineCues(cues),
      ...(markers && markers.length > 0 ? { markers } : {}),
      ...(filterTracks(parsed.mutedTracks) ? { mutedTracks: filterTracks(parsed.mutedTracks) } : {}),
      ...(filterTracks(parsed.soloTracks) ? { soloTracks: filterTracks(parsed.soloTracks) } : {}),
      ...(filterTracks(parsed.lockedTracks) ? { lockedTracks: filterTracks(parsed.lockedTracks) } : {}),
      ...(mutedZoneKeys && mutedZoneKeys.length > 0 ? { mutedZoneKeys } : {}),
      ...(rawLoopStart !== undefined ? { loopStartSec: rawLoopStart } : {}),
      ...(rawLoopEnd !== undefined ? { loopEndSec: rawLoopEnd } : {}),
    };
  } catch {
    return null;
  }
}

export function loadStoredTimecodeShow(): TimecodeShow {
  try {
    if (typeof window === 'undefined') return buildPresetFestivalIntroShow();
    const raw = window.localStorage.getItem(TIMECODE_STORAGE_KEY);
    if (!raw) return buildPresetFestivalIntroShow();
    return parseTimecodeShowJson(raw) ?? buildPresetFestivalIntroShow();
  } catch {
    return buildPresetFestivalIntroShow();
  }
}

export function saveStoredTimecodeShow(show: TimecodeShow): void {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(TIMECODE_STORAGE_KEY, JSON.stringify(show));
  } catch {
    // ignore quota errors
  }
}

/**
 * Clamps Arrangement View loop brace start/end within [0, durationSec]
 * while preserving a minimum playable span.
 */
export function clampLoopBrace(
  startSec: number,
  endSec: number,
  durationSec: number,
  minSpanSec = 0.5
): { startSec: number; endSec: number } {
  const safeDur = Math.max(minSpanSec, Number.isFinite(durationSec) ? durationSec : 32);
  const safeMin = Math.min(safeDur, Math.max(0.25, minSpanSec));
  let s = Number.isFinite(startSec) ? startSec : 0;
  let e = Number.isFinite(endSec) ? endSec : safeDur;
  if (e < s) {
    const tmp = s;
    s = e;
    e = tmp;
  }
  s = Math.max(0, Math.min(safeDur - safeMin, s));
  e = Math.max(s + safeMin, Math.min(safeDur, e));
  return {
    startSec: Math.round(s * 100) / 100,
    endSec: Math.round(e * 100) / 100,
  };
}

export interface MiniClipEvent {
  xPct: number;
  wPct: number;
  yPct: number;
}

/**
 * Builds deterministic mini MIDI/data event bars inside an Arrangement clip
 * so every cue block renders an Ableton-style pattern preview.
 */
export function buildMiniClipEvents(
  cue: Pick<TimelineCue, 'id' | 'action' | 'durationSec' | 'fadeSec' | 'track'>,
  bpm = 128
): MiniClipEvent[] {
  const dur = Math.max(0.25, cue.durationSec ?? 2.5);
  const beatSec = 60 / Math.max(40, Math.min(240, bpm || 128));
  const rawSteps = Math.round(dur / Math.max(0.2, beatSec * 0.5));
  const count = Math.max(2, Math.min(12, rawSteps));
  const seed = cue.id.split('').reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) & 0xffff, 17);
  const events: MiniClipEvent[] = [];

  const isStrobe = cue.action === 'strobe_on' || cue.action === 'fireworks' || cue.action === 'pyro_burst';
  for (let i = 0; i < count; i++) {
    const xPct = (i / count) * 96 + 2;
    const baseW = (96 / count) * (isStrobe ? 0.52 : 0.72);
    const laneHash = (seed + i * 7 + (cue.action.length * 3)) % 5;
    const yPct = isStrobe ? 22 + (i % 2) * 32 : 18 + laneHash * 14;
    events.push({
      xPct: Math.round(xPct * 10) / 10,
      wPct: Math.max(3, Math.round(baseW * 10) / 10),
      yPct,
    });
  }
  return events;
}

/**
 * Computes normalized SVG polyline points (0..100 x 0..100) for the audio/master
 * automation curve overlay inside the Arrangement ruler/waveform lane.
 */
export function buildAutomationLinePoints(
  cues: readonly TimelineCue[],
  durationSec: number
): string {
  const safeDur = Math.max(1, Number.isFinite(durationSec) ? durationSec : 32);
  if (cues.length === 0) return '0,70 100,70';
  const sorted = sortTimelineCues([...cues]);
  const pts: string[] = ['0,72'];
  for (const cue of sorted) {
    const xStart = Math.max(0, Math.min(100, (cue.timeSec / safeDur) * 100));
    const dur = Math.max(0.2, cue.durationSec ?? 2.5);
    const xEnd = Math.max(xStart, Math.min(100, ((cue.timeSec + dur) / safeDur) * 100));
    const dimmer =
      typeof cue.consolePatch?.masterDimmer === 'number'
        ? Math.max(0, Math.min(1, cue.consolePatch.masterDimmer))
        : cue.action === 'blackout' || cue.action === 'strobe_off'
        ? 0.08
        : cue.action === 'fireworks' || cue.action === 'pyro_burst' || cue.action === 'strobe_on'
        ? 0.96
        : 0.72;
    const y = Math.round((1 - dimmer) * 76 + 10);
    pts.push(`${xStart.toFixed(2)},${y}`);
    pts.push(`${xEnd.toFixed(2)},${y}`);
  }
  pts.push('100,72');
  return pts.join(' ');
}

