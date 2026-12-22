import type { ConsoleState, LaserPattern, PieceFxConfig } from '../types/stage';
import {
  clampCueDurationSec,
  snapTimeToBeat,
  type StageTimecodeTrack,
  type TimelineCue,
  type TimelineTrackId,
} from '../utils/timecodeEngine';
import { getLaserPatternCode } from './laserPatterns';

export type PaletteCategoryId =
  | 'laser_beams'
  | 'waves'
  | 'kaleidoscope'
  | 'strobe'
  | 'blinders'
  | 'color_sweeps';

export type CueEnvelopeKind =
  | 'flat'
  | 'ramp_up'
  | 'decay'
  | 'wave'
  | 'strobe_gate'
  | 'burst'
  | 'pulse';

export type DurationInputUnit = 'sec' | 'ms' | 'beats';

export const LONG_PRESS_DURATION_MS = 420;
export const LONG_PRESS_MOVE_TOLERANCE_PX = 8;

export interface CuePaletteCategoryMeta {
  id: PaletteCategoryId;
  label: string;
  labelAr: string;
  labelFr: string;
  accent: string;
}

export interface CuePaletteItem {
  id: string;
  category: PaletteCategoryId;
  title: string;
  titleAr: string;
  shortCode: string;
  color: string;
  defaultDurationSec: number;
  envelope: CueEnvelopeKind;
  preferredTrack: TimelineTrackId;
  pieceFxPatch: Partial<PieceFxConfig>;
  consolePatch?: Partial<ConsoleState>;
}

export const CUE_PALETTE_CATEGORIES: readonly CuePaletteCategoryMeta[] = [
  {
    id: 'laser_beams',
    label: 'Laser Beams',
    labelAr: 'أشعة الليزر',
    labelFr: 'Faisceaux Laser',
    accent: '#22d3ee',
  },
  {
    id: 'waves',
    label: 'Waves',
    labelAr: 'موجات',
    labelFr: 'Vagues',
    accent: '#38bdf8',
  },
  {
    id: 'kaleidoscope',
    label: 'Kaleidoscope',
    labelAr: 'كاليدوسكوب',
    labelFr: 'Kaléidoscope',
    accent: '#c084fc',
  },
  {
    id: 'strobe',
    label: 'Strobe',
    labelAr: 'ستروب',
    labelFr: 'Strobe',
    accent: '#facc15',
  },
  {
    id: 'blinders',
    label: 'Blinders',
    labelAr: 'بلايندر',
    labelFr: 'Blinders',
    accent: '#fb923c',
  },
  {
    id: 'color_sweeps',
    label: 'Color Sweeps',
    labelAr: 'تمويج الألوان',
    labelFr: 'Balayages Couleur',
    accent: '#34d399',
  },
];

export const CUE_PALETTE_ITEMS: readonly CuePaletteItem[] = [
  // Laser Beams
  {
    id: 'pal_laser_gun',
    category: 'laser_beams',
    title: 'Laser Gun',
    titleAr: 'ليزر قان',
    shortCode: 'P3',
    color: '#22d3ee',
    defaultDurationSec: 2,
    envelope: 'pulse',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'single_beam', color: '#22d3ee', intensityMul: 1.2 },
    consolePatch: { masterPower: true, laserPattern: 'single_beam' },
  },
  {
    id: 'pal_flat_fan',
    category: 'laser_beams',
    title: 'Flat Fan',
    titleAr: 'مروحة ليزر',
    shortCode: 'P4',
    color: '#06b6d4',
    defaultDurationSec: 4,
    envelope: 'flat',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'fan', color: '#06b6d4', spreadMul: 1.1 },
    consolePatch: { masterPower: true, laserPattern: 'fan' },
  },
  {
    id: 'pal_3d_tunnel',
    category: 'laser_beams',
    title: '3D Tunnel',
    titleAr: 'نفق 3D',
    shortCode: 'P5',
    color: '#6366f1',
    defaultDurationSec: 4,
    envelope: 'ramp_up',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'tunnel', color: '#6366f1', speedMul: 1.1 },
    consolePatch: { masterPower: true, laserPattern: 'tunnel' },
  },
  {
    id: 'pal_x_beams',
    category: 'laser_beams',
    title: 'X-Beams',
    titleAr: 'تقاطع X',
    shortCode: 'P6',
    color: '#2dd4bf',
    defaultDurationSec: 3,
    envelope: 'burst',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'x_beams', color: '#2dd4bf', intensityMul: 1.15 },
    consolePatch: { masterPower: true, laserPattern: 'x_beams' },
  },
  {
    id: 'pal_sky_pillars',
    category: 'laser_beams',
    title: 'Sky Pillars',
    titleAr: 'أعمدة السماء',
    shortCode: 'P8',
    color: '#60a5fa',
    defaultDurationSec: 4,
    envelope: 'ramp_up',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'sky_pillars', color: '#60a5fa', spreadMul: 1.2 },
    consolePatch: { masterPower: true, laserPattern: 'sky_pillars' },
  },

  // Waves
  {
    id: 'pal_flatwave',
    category: 'waves',
    title: 'Flatwave',
    titleAr: 'موجة مسطحة',
    shortCode: 'P2',
    color: '#38bdf8',
    defaultDurationSec: 4,
    envelope: 'wave',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'sine_wave_sheet', color: '#38bdf8', speedMul: 1.0 },
    consolePatch: { masterPower: true, laserPattern: 'sine_wave_sheet' },
  },
  {
    id: 'pal_liquid_sky',
    category: 'waves',
    title: 'Liquid Sky',
    titleAr: 'سقف سائل',
    shortCode: 'P7',
    color: '#0ea5e9',
    defaultDurationSec: 5,
    envelope: 'wave',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'liquid_sky', color: '#0ea5e9', spreadMul: 1.25 },
    consolePatch: { masterPower: true, laserPattern: 'liquid_sky' },
  },
  {
    id: 'pal_double_helix',
    category: 'waves',
    title: 'Double Helix',
    titleAr: 'حلزون مزدوج',
    shortCode: 'P13',
    color: '#818cf8',
    defaultDurationSec: 4,
    envelope: 'wave',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'double_helix', color: '#818cf8', speedMul: 1.2 },
    consolePatch: { masterPower: true, laserPattern: 'double_helix' },
  },
  {
    id: 'pal_ivl_curtain',
    category: 'waves',
    title: 'IVL Curtain',
    titleAr: 'ستارة ضوئية',
    shortCode: 'P11',
    color: '#2dd4bf',
    defaultDurationSec: 4,
    envelope: 'ramp_up',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'ivl_curtain', color: '#2dd4bf' },
    consolePatch: { masterPower: true, laserPattern: 'ivl_curtain' },
  },

  // Kaleidoscope
  {
    id: 'pal_kaleidoscope',
    category: 'kaleidoscope',
    title: 'Kaleidoscope',
    titleAr: 'كاليدوسكوب',
    shortCode: 'P16',
    color: '#c084fc',
    defaultDurationSec: 4,
    envelope: 'pulse',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'kaleidoscope', color: '#c084fc', speedMul: 1.15 },
    consolePatch: { masterPower: true, laserPattern: 'kaleidoscope' },
  },
  {
    id: 'pal_starburst',
    category: 'kaleidoscope',
    title: 'Prism Starburst',
    titleAr: 'نجمة منشورية',
    shortCode: 'P14',
    color: '#e879f9',
    defaultDurationSec: 3,
    envelope: 'burst',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'prism_starburst', color: '#e879f9' },
    consolePatch: { masterPower: true, laserPattern: 'prism_starburst' },
  },
  {
    id: 'pal_cross_matrix',
    category: 'kaleidoscope',
    title: 'Cross Matrix',
    titleAr: 'مصفوفة متقاطعة',
    shortCode: 'P15',
    color: '#a855f7',
    defaultDurationSec: 4,
    envelope: 'wave',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'cross_matrix', color: '#a855f7' },
    consolePatch: { masterPower: true, laserPattern: 'cross_matrix' },
  },
  {
    id: 'pal_grid_3d',
    category: 'kaleidoscope',
    title: '3D Grid',
    titleAr: 'شبكة 3D',
    shortCode: 'P9',
    color: '#9333ea',
    defaultDurationSec: 4,
    envelope: 'flat',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'grid_3d', color: '#9333ea' },
    consolePatch: { masterPower: true, laserPattern: 'grid_3d' },
  },

  // Strobe
  {
    id: 'pal_laser_strobe',
    category: 'strobe',
    title: 'Laser Strobe',
    titleAr: 'ستروب ليزر',
    shortCode: 'P1',
    color: '#facc15',
    defaultDurationSec: 2,
    envelope: 'strobe_gate',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'strobe', chop: true, color: '#facc15', speedMul: 1.5 },
    consolePatch: { masterPower: true, laserPattern: 'strobe' },
  },
  {
    id: 'pal_atomic_strobe',
    category: 'strobe',
    title: 'Atomic Strobe',
    titleAr: 'ستروب أوتوميك',
    shortCode: 'STR',
    color: '#fde047',
    defaultDurationSec: 2,
    envelope: 'strobe_gate',
    preferredTrack: 'lighting',
    pieceFxPatch: { enabled: true, lightMode: 'strobe', chop: true, color: '#ffffff', speedMul: 1.6 },
    consolePatch: { masterPower: true, manualStrobeHold: true },
  },
  {
    id: 'pal_chop_gate',
    category: 'strobe',
    title: 'Rapid Chop',
    titleAr: 'تقطيع سريع',
    shortCode: 'CHP',
    color: '#f59e0b',
    defaultDurationSec: 1.5,
    envelope: 'strobe_gate',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'single_beam', chop: true, color: '#f59e0b', speedMul: 1.8 },
  },

  // Blinders
  {
    id: 'pal_blinder_hit',
    category: 'blinders',
    title: 'Blinder Hit',
    titleAr: 'ضربة بلايندر',
    shortCode: 'BLD',
    color: '#fb923c',
    defaultDurationSec: 1.2,
    envelope: 'decay',
    preferredTrack: 'lighting',
    pieceFxPatch: { enabled: true, lightMode: 'blinder', color: '#fef08a', intensityMul: 1.6 },
    consolePatch: { masterPower: true, manualBlinderHold: true },
  },
  {
    id: 'pal_warm_flash',
    category: 'blinders',
    title: 'Warm Crowd Flood',
    titleAr: 'إضاءة جمهور دافئة',
    shortCode: 'FLD',
    color: '#f97316',
    defaultDurationSec: 2.5,
    envelope: 'ramp_up',
    preferredTrack: 'lighting',
    pieceFxPatch: { enabled: true, lightMode: 'wash', color: '#fb923c', intensityMul: 1.4 },
  },
  {
    id: 'pal_drop_overdrive',
    category: 'blinders',
    title: 'Drop Pulse',
    titleAr: 'نبضة دروب',
    shortCode: 'DRP',
    color: '#fb7185',
    defaultDurationSec: 2,
    envelope: 'burst',
    preferredTrack: 'lighting',
    pieceFxPatch: { enabled: true, lightMode: 'sweep', color: '#fb7185', intensityMul: 1.5 },
  },

  // Color Sweeps
  {
    id: 'pal_cyan_magenta',
    category: 'color_sweeps',
    title: 'Cyan Sweep',
    titleAr: 'مسح سماوي',
    shortCode: 'SWC',
    color: '#22d3ee',
    defaultDurationSec: 4,
    envelope: 'ramp_up',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'parallel_curtain', color: '#22d3ee', spreadMul: 1.3 },
    consolePatch: { laserColorPalette: 'cyber_cyan' },
  },
  {
    id: 'pal_emerald_wash',
    category: 'color_sweeps',
    title: 'Emerald Sweep',
    titleAr: 'مسح زمردي',
    shortCode: 'SWE',
    color: '#34d399',
    defaultDurationSec: 4,
    envelope: 'wave',
    preferredTrack: 'lighting',
    pieceFxPatch: { enabled: true, lightMode: 'wash', color: '#34d399', speedMul: 1.0 },
    consolePatch: { lightColorPalette: 'cyan' },
  },
  {
    id: 'pal_rgb_spectrum',
    category: 'color_sweeps',
    title: 'RGB Spectrum',
    titleAr: 'طيف RGB',
    shortCode: 'RGB',
    color: '#f472b6',
    defaultDurationSec: 6,
    envelope: 'wave',
    preferredTrack: 'lasers',
    pieceFxPatch: { enabled: true, laserPattern: 'cone', color: '#f472b6', speedMul: 1.1 },
    consolePatch: { laserColorPalette: 'rainbow' },
  },
  {
    id: 'pal_gold_rise',
    category: 'color_sweeps',
    title: 'Golden Rise',
    titleAr: 'صعود ذهبي',
    shortCode: 'GLD',
    color: '#fbbf24',
    defaultDurationSec: 4,
    envelope: 'ramp_up',
    preferredTrack: 'lighting',
    pieceFxPatch: { enabled: true, lightMode: 'wash', color: '#fbbf24', intensityMul: 1.3 },
    consolePatch: { lightColorPalette: 'amber' },
  },
];

export function getPaletteItemsByCategory(category: PaletteCategoryId): CuePaletteItem[] {
  return CUE_PALETTE_ITEMS.filter((item) => item.category === category);
}

export function snapDroppedTimeSec(
  rawSec: number,
  bpm: number,
  showDurationSec: number,
  snapEnabled: boolean,
  cueDurationSec: number,
  beatDiv = 2
): number {
  const safeShowDur = Math.max(8, showDurationSec);
  const maxStart = Math.max(0, safeShowDur - Math.min(safeShowDur, cueDurationSec));
  const candidate = snapEnabled
    ? snapTimeToBeat(rawSec, bpm, beatDiv)
    : Math.round(rawSec * 20) / 20;
  return Math.max(0, Math.min(maxStart, Math.round(candidate * 100) / 100));
}

export function buildCueFromPaletteItem(
  item: CuePaletteItem,
  track: StageTimecodeTrack,
  rawStartSec: number,
  bpm: number,
  showDurationSec: number,
  snapEnabled: boolean,
  idOverride?: string
): TimelineCue {
  const dur = clampCueDurationSec(item.defaultDurationSec);
  const startSec = snapDroppedTimeSec(rawStartSec, bpm, showDurationSec, snapEnabled, dur, 2);
  const isUnitTrack = Boolean(track.blockId);

  const pieceFx: PieceFxConfig = {
    enabled: true,
    color: item.color,
    ...item.pieceFxPatch,
  };

  if (track.fxCategory === 'light' && pieceFx.laserPattern) {
    delete pieceFx.laserPattern;
    if (!pieceFx.lightMode) {
      pieceFx.lightMode = item.category === 'strobe' ? 'strobe' : item.category === 'blinders' ? 'blinder' : 'wash';
    }
  } else if (track.fxCategory === 'laser' && pieceFx.lightMode && !pieceFx.laserPattern) {
    delete pieceFx.lightMode;
    pieceFx.laserPattern = item.category === 'strobe' ? 'strobe' : 'fan';
  } else if (track.fxCategory === 'pyro') {
    delete pieceFx.laserPattern;
    delete pieceFx.lightMode;
    if (!pieceFx.pyroMode || pieceFx.pyroMode === 'inherit') {
      pieceFx.pyroMode = 'active';
    }
  }

  const label = pieceFx.laserPattern
    ? `${getLaserPatternCode(pieceFx.laserPattern as LaserPattern)} ${item.title}`
    : item.title;

  return {
    id: idOverride ?? `cue-pal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    timeSec: startSec,
    durationSec: dur,
    track: track.trackId,
    action: track.fxCategory === 'laser' ? 'laser_pattern' : item.category === 'strobe' ? 'strobe_on' : 'console_patch',
    label,
    color: item.color,
    value: item.id,
    fadeSec: item.envelope === 'ramp_up' ? Math.min(1.2, Math.round(dur * 0.4 * 10) / 10) : undefined,
    targetBlockId: isUnitTrack ? track.blockId : undefined,
    pieceFx: isUnitTrack ? pieceFx : undefined,
    consolePatch: !isUnitTrack ? (item.consolePatch ?? { masterPower: true }) : undefined,
  };
}

export function inferCueEnvelope(cue: TimelineCue): CueEnvelopeKind {
  const pat = cue.pieceFx?.laserPattern ?? cue.consolePatch?.laserPattern;
  const lightMode = cue.pieceFx?.lightMode;
  const lower = cue.label.toLowerCase();

  if (pat === 'strobe' || cue.pieceFx?.chop || lightMode === 'strobe' || cue.action === 'strobe_on' || lower.includes('strobe')) {
    return 'strobe_gate';
  }
  if (
    pat === 'sine_wave_sheet' ||
    pat === 'liquid_sky' ||
    pat === 'double_helix' ||
    pat === 'cross_matrix' ||
    lower.includes('wave')
  ) {
    return 'wave';
  }
  if (lightMode === 'blinder' || lower.includes('blinder') || lower.includes('hit')) {
    return 'decay';
  }
  if (cue.fadeSec && cue.fadeSec > 0) {
    return 'ramp_up';
  }
  if (
    pat === 'prism_starburst' ||
    pat === 'x_beams' ||
    cue.action === 'fireworks' ||
    cue.action === 'pyro_burst' ||
    cue.triggerHeavyDrop
  ) {
    return 'burst';
  }
  if (pat === 'single_beam' || pat === 'kaleidoscope' || lightMode === 'sweep') {
    return 'pulse';
  }
  return 'flat';
}

export function getCueEnvelopeSvgPaths(kind: CueEnvelopeKind): { line: string; fill: string } {
  switch (kind) {
    case 'strobe_gate':
      return {
        line: '0,22 0,4 8,4 8,22 14,22 14,4 22,4 22,22 28,22 28,4 36,4 36,22 42,22 42,4 50,4 50,22 56,22 56,4 64,4 64,22 70,22 70,4 78,4 78,22 84,22 84,4 92,4 92,22 100,22',
        fill: '0,24 0,4 8,4 8,22 14,22 14,4 22,4 22,22 28,22 28,4 36,4 36,22 42,22 42,4 50,4 50,22 56,22 56,4 64,4 64,22 70,22 70,4 78,4 78,22 84,22 84,4 92,4 92,22 100,22 100,24',
      };
    case 'wave':
      return {
        line: '0,16 12,5 25,18 38,6 50,17 62,5 75,18 88,6 100,15',
        fill: '0,24 0,16 12,5 25,18 38,6 50,17 62,5 75,18 88,6 100,15 100,24',
      };
    case 'ramp_up':
      return {
        line: '0,22 82,4 100,6',
        fill: '0,24 0,22 82,4 100,6 100,24',
      };
    case 'decay':
      return {
        line: '0,3 14,5 38,14 70,20 100,22',
        fill: '0,24 0,3 14,5 38,14 70,20 100,22 100,24',
      };
    case 'burst':
      return {
        line: '0,21 10,3 24,16 42,4 58,18 76,6 100,22',
        fill: '0,24 0,21 10,3 24,16 42,4 58,18 76,6 100,22 100,24',
      };
    case 'pulse':
      return {
        line: '0,19 16,19 20,4 32,4 36,19 60,19 64,4 76,4 80,19 100,19',
        fill: '0,24 0,19 16,19 20,4 32,4 36,19 60,19 64,4 76,4 80,19 100,19 100,24',
      };
    case 'flat':
    default:
      return {
        line: '0,8 100,8',
        fill: '0,24 0,8 100,8 100,24',
      };
  }
}

export function secToDurationUnit(sec: number, bpm: number, unit: DurationInputUnit): number {
  const safeSec = clampCueDurationSec(sec);
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  if (unit === 'ms') return Math.round(safeSec * 1000);
  if (unit === 'beats') {
    const beatsPerSec = safeBpm / 60;
    return Math.round(safeSec * beatsPerSec * 100) / 100;
  }
  return Math.round(safeSec * 100) / 100;
}

export function durationUnitToSec(value: number, bpm: number, unit: DurationInputUnit): number {
  const safeVal = Number.isFinite(value) ? Math.max(0, value) : 0.1;
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  if (unit === 'ms') return clampCueDurationSec(safeVal / 1000);
  if (unit === 'beats') {
    const secPerBeat = 60 / safeBpm;
    return clampCueDurationSec(safeVal * secPerBeat);
  }
  return clampCueDurationSec(safeVal);
}

export function formatDurationByUnit(sec: number, bpm: number, unit: DurationInputUnit): string {
  const val = secToDurationUnit(sec, bpm, unit);
  if (unit === 'ms') return `${val} ms`;
  if (unit === 'beats') return `${val} beats`;
  return `${val.toFixed(sec < 10 ? 2 : 1)} s`;
}

export function computeOverlayAnchorPosition(
  anchorRect: { left: number; top: number; width: number; height: number },
  viewportW: number,
  viewportH: number,
  menuW = 148,
  menuH = 68,
  margin = 10
): { left: number; top: number } {
  const centerX = anchorRect.left + anchorRect.width / 2;
  let left = centerX - menuW / 2;
  let top = anchorRect.top - menuH - 10;

  if (top < margin) {
    top = anchorRect.top + anchorRect.height + 10;
  }
  left = Math.max(margin, Math.min(Math.max(margin, viewportW - menuW - margin), left));
  top = Math.max(margin, Math.min(Math.max(margin, viewportH - menuH - margin), top));
  return { left: Math.round(left), top: Math.round(top) };
}
