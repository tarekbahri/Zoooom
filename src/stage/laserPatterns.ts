import { isProLaserType, type LaserPattern, type VoxelBlock } from '../types/stage';

export interface LaserPatternMeta {
  /** Compact numbered slot label shown in square tiles (e.g. "P1", "P2", ...). */
  code: string;
  /** Numeric index 1..N matching the code. */
  index: number;
  /** Canonical LaserPattern ID used by the 3D engine. */
  id: LaserPattern;
  /** Human-readable English label for tooltips and active readout. */
  label: string;
  /** Localized Arabic label for tooltips and active readout. */
  labelAr: string;
  /** True when included in the compact Live Console essentials bank. */
  essential: boolean;
}

/**
 * Single source of truth for numbered laser pattern tiles across
 * Live Console (essentials P1..P8), Build Mode RFX (all P1..P17),
 * and Timecode Timeline (all P1..P17).
 */
export const ALL_LASER_PATTERNS: readonly LaserPatternMeta[] = [
  // Essential Live Bank (P1..P8)
  { code: 'P1', index: 1, id: 'strobe', label: 'Strobe', labelAr: 'ستروب', essential: true },
  { code: 'P2', index: 2, id: 'sine_wave_sheet', label: 'Flatwave', labelAr: 'موجة مسطحة', essential: true },
  { code: 'P3', index: 3, id: 'single_beam', label: 'Laser Gun', labelAr: 'ليزر قان', essential: true },
  { code: 'P4', index: 4, id: 'fan', label: 'Flat Fan', labelAr: 'مروحة', essential: true },
  { code: 'P5', index: 5, id: 'tunnel', label: '3D Tunnel', labelAr: 'نفق 3D', essential: true },
  { code: 'P6', index: 6, id: 'x_beams', label: 'X-Beams', labelAr: 'تقاطع X', essential: true },
  { code: 'P7', index: 7, id: 'liquid_sky', label: 'Liquid Sky', labelAr: 'سقف سائل', essential: true },
  { code: 'P8', index: 8, id: 'sky_pillars', label: 'Sky Pillars', labelAr: 'أعمدة سماء', essential: true },

  // Extended Build & Timeline Bank (P9..P17)
  { code: 'P9', index: 9, id: 'grid_3d', label: '3D Grid', labelAr: 'شبكة 3D', essential: false },
  { code: 'P10', index: 10, id: 'parallel_curtain', label: 'BeamBar Wall', labelAr: 'ستارة متوازية', essential: false },
  { code: 'P11', index: 11, id: 'ivl_curtain', label: 'IVL Curtain', labelAr: 'ستارة IVL', essential: false },
  { code: 'P12', index: 12, id: 'cone', label: 'Cones', labelAr: 'مخاريط', essential: false },
  { code: 'P13', index: 13, id: 'double_helix', label: 'Double Helix', labelAr: 'حلزون مزدوج', essential: false },
  { code: 'P14', index: 14, id: 'prism_starburst', label: 'Prism Star', labelAr: 'نجمة موشور', essential: false },
  { code: 'P15', index: 15, id: 'cross_matrix', label: 'Cross-Matrix', labelAr: 'مصفوفة متقاطعة', essential: false },
  { code: 'P16', index: 16, id: 'kaleidoscope', label: 'Kaleidoscope', labelAr: 'مشكال', essential: false },
  { code: 'P17', index: 17, id: 'logo_text', label: 'Logo / Text', labelAr: 'لوغو / نص', essential: false },
] as const;

export const ESSENTIAL_LASER_PATTERNS: readonly LaserPatternMeta[] = ALL_LASER_PATTERNS.filter(
  (p) => p.essential
);

const LASER_PATTERN_BY_ID = new Map<LaserPattern, LaserPatternMeta>(
  ALL_LASER_PATTERNS.map((p) => [p.id, p])
);

export function getLaserPatternMeta(
  pattern: LaserPattern | 'inherit' | undefined
): LaserPatternMeta | null {
  if (!pattern || pattern === 'inherit' || pattern === 'blackout') return null;
  return LASER_PATTERN_BY_ID.get(pattern) ?? null;
}

export function getLaserPatternCode(pattern: LaserPattern | 'inherit' | undefined): string {
  if (!pattern || pattern === 'inherit') return 'AUTO';
  if (pattern === 'blackout') return 'OFF';
  return LASER_PATTERN_BY_ID.get(pattern)?.code ?? pattern.toUpperCase();
}

export function getLaserPatternLabel(
  pattern: LaserPattern | 'inherit' | undefined,
  lang: 'en' | 'ar' | 'fr' | 'de' = 'en'
): string {
  if (!pattern || pattern === 'inherit') return lang === 'ar' ? 'تلقائي' : 'Console';
  if (pattern === 'blackout') return lang === 'ar' ? 'إطفاء' : 'Blackout';
  const meta = LASER_PATTERN_BY_ID.get(pattern);
  if (!meta) return pattern;
  return lang === 'ar' ? meta.labelAr : meta.label;
}

export type RfxEditScope = 'single' | 'selected' | 'all_same' | 'all_lasers';

export function resolveRfxTargetIds(params: {
  activeBlock: VoxelBlock | null;
  selectedBlockIds: readonly string[];
  allBlocks: readonly VoxelBlock[];
  scope: RfxEditScope;
}): string[] {
  const { activeBlock, selectedBlockIds, allBlocks, scope } = params;
  if (!activeBlock) return [];

  if (scope === 'single') {
    return [activeBlock.id];
  }

  if (scope === 'all_lasers' && isProLaserType(activeBlock.type)) {
    return allBlocks.filter((b) => isProLaserType(b.type)).map((b) => b.id);
  }

  if (scope === 'all_same') {
    return allBlocks.filter((b) => b.type === activeBlock.type).map((b) => b.id);
  }

  // scope === 'selected': match active block + all other selected blocks of the same RFX family
  const activeIsLaser = isProLaserType(activeBlock.type);
  const selSet = new Set(selectedBlockIds);
  const matched = allBlocks
    .filter((b) => {
      if (b.id === activeBlock.id) return true;
      if (!selSet.has(b.id)) return false;
      if (activeIsLaser) return isProLaserType(b.type);
      return b.type === activeBlock.type;
    })
    .map((b) => b.id);

  return matched.length > 0 ? matched : [activeBlock.id];
}

export function getSelectedSameFamilyIds(params: {
  activeBlock: VoxelBlock | null;
  selectedBlockIds: readonly string[];
  allBlocks: readonly VoxelBlock[];
}): string[] {
  return resolveRfxTargetIds({ ...params, scope: 'selected' });
}

export type TimelineLaserScope = 'single' | 'selected' | 'all_lasers';

export function resolveTimelineLaserTargetCueIds<
  T extends { id: string; track?: string; targetBlockId?: string }
>(params: {
  activeCueId: string | null;
  selectedCueIds: readonly string[];
  cues: readonly T[];
  scope: TimelineLaserScope;
  isLaserCue: (cue: T) => boolean;
}): string[] {
  const { activeCueId, selectedCueIds, cues, scope, isLaserCue } = params;
  if (scope === 'all_lasers') {
    return cues.filter((c) => isLaserCue(c)).map((c) => c.id);
  }
  if (scope === 'selected') {
    const selSet = new Set(selectedCueIds);
    const matching = cues.filter((c) => selSet.has(c.id) && isLaserCue(c)).map((c) => c.id);
    if (matching.length > 0) return matching;
  }
  return activeCueId ? [activeCueId] : [];
}
