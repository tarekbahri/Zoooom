import {
  getArenaSkyMood,
  type AppMode,
  type ArenaFloorId,
  type ArenaSkyMoodId,
} from '../types/stage';

export type SceneLightingMode = 'studio_daylight' | 'live_night';

export const STUDIO_DAYLIGHT_BG_HEX = 0xdce3ec;
export const STUDIO_DAYLIGHT_FOG_HEX = 0xdce3ec;
export const STUDIO_DAYLIGHT_FLOOR_HEX = 0xcbd5e1;
export const STUDIO_DAYLIGHT_GRID_PRIMARY_HEX = 0x475569;
export const STUDIO_DAYLIGHT_GRID_SECONDARY_HEX = 0x94a3b8;
export const STUDIO_DAYLIGHT_SUBGRID_PRIMARY_HEX = 0x334155;
export const STUDIO_DAYLIGHT_SUBGRID_SECONDARY_HEX = 0x64748b;

export interface ResolvedSceneLightingConfig {
  lightingMode: SceneLightingMode;
  isDaylightStudio: boolean;
  isWorkLightActive: boolean;
  bgHex: number;
  fogHex: number;
  fogDensity: number;
  hemiIntensity: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  keyIntensity: number;
  keyColorHex: number;
  fillIntensity: number;
  fillColorHex: number;
  shadowKeyIntensity: number;
  environmentIntensity: number;
  allowStudioShadows: boolean;
  useTexturedFloorInStudio: boolean;
}

export interface SceneLightingInputs {
  mode: AppMode;
  displayPureMode: boolean;
  masterPower: boolean;
  workLightEnabled: boolean;
  hazeDensity: number;
  floorPreset: ArenaFloorId;
  skyMood: ArenaSkyMoodId;
  builderFloorMode?: 'cad_grid' | 'venue_floor';
}

/**
 * Resolves scene environment & lighting configuration:
 * - "1. BUILDER" (when not in Stage Display Mirror / pure live override):
 *   Clean glare-free architectural CAD studio (#dce3ec sky, calm matte #cbd5e1 ground or non-glare Venue Floor when builderFloorMode === 'venue_floor', crisp directional shadows).
 * - "2. LIVE CONSOLE" / Stage Display Mode:
 *   Full concert show night mode driven by selected sky mood, haze, and DMX master output.
 */
export function resolveSceneLightingConfig(
  inputs: SceneLightingInputs
): ResolvedSceneLightingConfig {
  const {
    mode,
    displayPureMode,
    masterPower,
    workLightEnabled,
    hazeDensity,
    skyMood,
    builderFloorMode = 'cad_grid',
  } = inputs;

  const activeSkyMood = getArenaSkyMood(skyMood);
  const inBuilderStudio = !displayPureMode && mode === 'builder';

  if (inBuilderStudio) {
    const showTexturedFloor = builderFloorMode === 'venue_floor';
    const isStageLabSunset = skyMood === 'stage_lab_sunset';
    return {
      lightingMode: 'studio_daylight',
      isDaylightStudio: true,
      isWorkLightActive: true,
      bgHex: isStageLabSunset ? 0xc2410c : STUDIO_DAYLIGHT_BG_HEX,
      fogHex: isStageLabSunset ? 0xea580c : STUDIO_DAYLIGHT_FOG_HEX,
      fogDensity: isStageLabSunset ? 0.00085 : showTexturedFloor ? 0.00095 : 0.00115,
      hemiIntensity: isStageLabSunset
        ? (showTexturedFloor ? 0.86 : 0.78)
        : (showTexturedFloor ? 0.78 : 0.72),
      hemiSkyHex: isStageLabSunset ? 0xfdba74 : 0xf1f5f9,
      hemiGroundHex: isStageLabSunset ? 0x44403c : 0x64748b,
      keyIntensity: showTexturedFloor ? 0.34 : 0.28,
      keyColorHex: isStageLabSunset ? 0xfff3e0 : 0xf8fafc,
      fillIntensity: 0.22,
      fillColorHex: isStageLabSunset ? 0xfed7aa : 0xdbeafe,
      shadowKeyIntensity: showTexturedFloor ? 0.92 : 0.85,
      environmentIntensity: 0.72,
      allowStudioShadows: true,
      useTexturedFloorInStudio: showTexturedFloor,
    };
  }

  // "2. LIVE CONSOLE" or Stage Display Mode
  const isStageLabSunset = skyMood === 'stage_lab_sunset';
  const liveWorkBoost = !displayPureMode && !masterPower && workLightEnabled;
  return {
    lightingMode: 'live_night',
    isDaylightStudio: false,
    isWorkLightActive: liveWorkBoost,
    bgHex:
      liveWorkBoost && skyMood === 'night'
        ? activeSkyMood.workLightBgHex
        : activeSkyMood.bgHex,
    fogHex:
      liveWorkBoost && skyMood === 'night'
        ? activeSkyMood.workLightBgHex
        : activeSkyMood.fogHex,
    fogDensity: activeSkyMood.fogBaseDensity * 0.45 + hazeDensity * 0.0045,
    hemiIntensity:
      skyMood === 'night'
        ? Math.max(activeSkyMood.ambientIntensity, 0.14)
        : Math.max(activeSkyMood.ambientIntensity, isStageLabSunset ? 0.44 : 0.36),
    hemiSkyHex: activeSkyMood.ambientSkyHex,
    hemiGroundHex: activeSkyMood.ambientGroundHex,
    keyIntensity: liveWorkBoost ? 0.5 : isStageLabSunset ? 0.22 : 0,
    keyColorHex: isStageLabSunset ? 0xfff3e0 : 0xe2e8f0,
    fillIntensity: isStageLabSunset ? 0.16 : 0,
    fillColorHex: isStageLabSunset ? 0xfed7aa : 0xdbeafe,
    shadowKeyIntensity: masterPower ? 0.55 : 0,
    environmentIntensity: isStageLabSunset
      ? (masterPower ? 0.46 : 0.32)
      : (masterPower ? 0.30 : 0.18),
    allowStudioShadows: false,
    useTexturedFloorInStudio: false,
  };
}
