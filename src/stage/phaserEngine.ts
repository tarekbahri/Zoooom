import {
  clampCueDurationSec,
  type StageTimecodeTrack,
  type TimelineCue,
} from '../utils/timecodeEngine';

export type PhaserShape =
  | 'wave'
  | 'chase'
  | 'circle'
  | 'figure8'
  | 'rainbow'
  | 'symmetrical_fan';

export interface PhaserConfig {
  shape: PhaserShape;
  bpmSync: boolean;
  speedHz: number;
  size: number; // 0.1..1.0
  phaseOffsetDeg: number; // 0..360
  wings: 1 | 2 | 4;
  steps: number; // 2..8
  baseColor: string;
  secondaryColor: string;
}

export const PHASER_SHAPE_META: ReadonlyArray<{
  id: PhaserShape;
  label: string;
  labelAr: string;
  accent: string;
}> = [
  { id: 'wave', label: 'Wave', labelAr: 'موجة', accent: '#22d3ee' },
  { id: 'chase', label: 'Chase', labelAr: 'مطاردة', accent: '#facc15' },
  { id: 'circle', label: 'Circle', labelAr: 'دائرة', accent: '#a78bfa' },
  { id: 'figure8', label: 'Figure-8', labelAr: 'شكل 8', accent: '#f472b6' },
  { id: 'rainbow', label: 'Rainbow', labelAr: 'قوس قزح', accent: '#34d399' },
  { id: 'symmetrical_fan', label: 'Sym. Fan', labelAr: 'مروحة متناظرة', accent: '#fb923c' },
];

export const DEFAULT_PHASER_CONFIG: PhaserConfig = {
  shape: 'wave',
  bpmSync: true,
  speedHz: 1.0,
  size: 0.75,
  phaseOffsetDeg: 180,
  wings: 2,
  steps: 4,
  baseColor: '#22d3ee',
  secondaryColor: '#f472b6',
};

export interface PhaserSample {
  dimmer: number; // 0..1
  panOffset: number; // -1..1
  tiltOffset: number; // -1..1
  hueDeg: number; // 0..360
  colorHex: string;
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  const toHex = (n: number) =>
    Math.round((n + m) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function normalizeWingIndex(idx: number, total: number, wings: 1 | 2 | 4): number {
  if (total <= 1) return 0;
  const t = idx / (total - 1); // 0..1
  if (wings === 1) return t;
  if (wings === 2) {
    return t <= 0.5 ? t * 2 : (1 - t) * 2;
  }
  // 4 wings: mirror folded twice
  const q = (t * 2) % 1;
  return q <= 0.5 ? q * 2 : (1 - q) * 2;
}

/**
 * Evaluates a single fixture's grandMA3-style phaser output at timeSec.
 */
export function computePhaserSample(
  config: PhaserConfig,
  fixtureIndex: number,
  totalFixtures: number,
  timeSec: number,
  bpm = 128
): PhaserSample {
  const safeTotal = Math.max(1, totalFixtures);
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  const freqHz = config.bpmSync ? (safeBpm / 60) * Math.max(0.25, config.speedHz) : Math.max(0.1, config.speedHz);
  const wingNorm = normalizeWingIndex(fixtureIndex, safeTotal, config.wings);
  const phaseRad = ((wingNorm * config.phaseOffsetDeg) * Math.PI) / 180;
  const theta = timeSec * freqHz * Math.PI * 2 + phaseRad;
  const size = Math.max(0.1, Math.min(1, config.size));

  let dimmer = 1;
  let panOffset = 0;
  let tiltOffset = 0;
  let hueDeg = ((theta * 180) / Math.PI) % 360;
  if (hueDeg < 0) hueDeg += 360;
  let colorHex = config.baseColor;

  switch (config.shape) {
    case 'chase': {
      const steps = Math.max(2, Math.min(8, Math.round(config.steps)));
      const phaseNorm = (((theta / (Math.PI * 2)) % 1) + 1) % 1;
      const activeStep = Math.floor(phaseNorm * steps);
      dimmer = activeStep === 0 ? 1 : Math.max(0.08, 1 - activeStep * 0.45);
      colorHex = activeStep % 2 === 0 ? config.baseColor : config.secondaryColor;
      break;
    }
    case 'circle': {
      panOffset = Math.cos(theta) * size;
      tiltOffset = Math.sin(theta) * size;
      dimmer = 0.72 + 0.28 * Math.sin(theta);
      break;
    }
    case 'figure8': {
      panOffset = Math.sin(theta) * size;
      tiltOffset = Math.sin(theta * 2) * size * 0.65;
      dimmer = 0.7 + 0.3 * Math.abs(Math.cos(theta));
      break;
    }
    case 'rainbow': {
      dimmer = 0.85 + 0.15 * Math.sin(theta);
      panOffset = Math.sin(theta * 0.5) * size * 0.3;
      colorHex = hslToHex(hueDeg, 0.92, 0.58);
      break;
    }
    case 'symmetrical_fan': {
      const side = fixtureIndex < safeTotal / 2 ? -1 : 1;
      const spread = normalizeWingIndex(fixtureIndex, safeTotal, 2);
      panOffset = side * (0.25 + spread * 0.75) * size * Math.cos(theta * 0.5);
      tiltOffset = Math.sin(theta) * size * 0.55;
      dimmer = 0.65 + 0.35 * (0.5 + 0.5 * Math.sin(theta));
      break;
    }
    case 'wave':
    default: {
      const waveVal = 0.5 + 0.5 * Math.sin(theta);
      dimmer = 0.15 + 0.85 * waveVal;
      tiltOffset = Math.sin(theta) * size * 0.5;
      colorHex = waveVal > 0.55 ? config.baseColor : config.secondaryColor;
      break;
    }
  }

  return {
    dimmer: Math.max(0, Math.min(1, Math.round(dimmer * 1000) / 1000)),
    panOffset: Math.max(-1, Math.min(1, Math.round(panOffset * 1000) / 1000)),
    tiltOffset: Math.max(-1, Math.min(1, Math.round(tiltOffset * 1000) / 1000)),
    hueDeg: Math.round(hueDeg),
    colorHex,
  };
}

/**
 * Bakes a grandMA3-style Phaser pattern across target fixture tracks as staggered TimelineCue clips.
 */
export function bakePhaserToTimelineCues(
  config: PhaserConfig,
  tracks: readonly StageTimecodeTrack[],
  startSec: number,
  bpm = 128
): TimelineCue[] {
  if (tracks.length === 0) return [];
  const safeBpm = Math.max(40, Math.min(240, bpm || 128));
  const beatSec = 60 / safeBpm;
  const steps = Math.max(2, Math.min(8, Math.round(config.steps)));
  const stepDur = clampCueDurationSec(Math.max(0.25, beatSec / Math.max(0.5, config.speedHz)));
  const now = Date.now();
  const shapeLabel = PHASER_SHAPE_META.find((m) => m.id === config.shape)?.label ?? config.shape;
  const cues: TimelineCue[] = [];

  tracks.forEach((tr, trackIdx) => {
    const sample = computePhaserSample(config, trackIdx, tracks.length, startSec, safeBpm);
    const wingNorm = normalizeWingIndex(trackIdx, tracks.length, config.wings);
    const phaseStepOffset = (wingNorm * (config.phaseOffsetDeg / 360)) * stepDur * steps * 0.5;
    const t = Math.max(0, Math.round((startSec + phaseStepOffset) * 100) / 100);
    const fadeSec = config.shape === 'wave' || config.shape === 'rainbow' ? Math.round(stepDur * 0.35 * 10) / 10 : 0.1;

    cues.push({
      id: `phaser_${now}_${trackIdx}`,
      timeSec: t,
      durationSec: stepDur,
      fadeSec,
      fadeOutSec: fadeSec,
      track: tr.trackId,
      targetBlockId: tr.blockId,
      action: tr.fxCategory === 'laser' ? 'laser_pattern' : 'color_palette',
      label: `${shapeLabel} · ${tr.shortLabel}`,
      color: sample.colorHex,
      pieceFx: {
        enabled: true,
        color: sample.colorHex,
        secondaryColor: config.secondaryColor,
        intensityMul: Math.max(0.4, Math.min(1.5, 0.5 + sample.dimmer)),
        speedMul: Math.max(0.4, Math.min(2.0, config.speedHz)),
        ...(tr.fxCategory === 'laser'
          ? {
              laserPattern:
                config.shape === 'circle' || config.shape === 'figure8'
                  ? 'cone'
                  : config.shape === 'symmetrical_fan'
                  ? 'fan'
                  : 'sine_wave_sheet',
            }
          : {
              lightMode:
                config.shape === 'chase'
                  ? 'strobe'
                  : config.shape === 'circle' || config.shape === 'figure8'
                  ? 'circle'
                  : 'sweep',
            }),
      },
    });
  });

  return cues;
}
