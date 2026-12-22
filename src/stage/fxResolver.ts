import type {
  ConsoleState,
  LaserPattern,
  PieceFxConfig,
  PieceLightMode,
  PiecePyroMode,
  VoxelBlock,
} from '../types/stage';

export interface ResolvedPieceFx {
  hasOverride: boolean;
  enabled: boolean;
  laserPattern: LaserPattern | 'inherit';
  lightMode: PieceLightMode;
  pyroMode: PiecePyroMode;
  color: string | null;
  secondaryColor: string | null;
  chop: boolean;
  speedMul: number;
  intensityMul: number;
  spreadMul: number;
}

const DEFAULT_PIECE_FX: ResolvedPieceFx = {
  hasOverride: false,
  enabled: true,
  laserPattern: 'inherit',
  lightMode: 'inherit',
  pyroMode: 'inherit',
  color: null,
  secondaryColor: null,
  chop: false,
  speedMul: 1,
  intensityMul: 1,
  spreadMul: 1,
};

function clampMul(v: unknown, min: number, max: number, fallback = 1): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function sanitizeHex(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
  return null;
}

/**
 * Resolves effective per-piece FX configuration by layering:
 *   Timecode/Live runtime blockFxOverrides[block.id] -> persisted block.fxConfig -> defaults
 */
export function resolvePieceFxConfig(
  block: Pick<VoxelBlock, 'id' | 'fxConfig'> | undefined | null,
  consoleState: Pick<ConsoleState, 'blockFxOverrides'> | undefined | null
): ResolvedPieceFx {
  if (!block) return DEFAULT_PIECE_FX;
  const persisted = block.fxConfig;
  const runtime = consoleState?.blockFxOverrides?.[block.id];
  if (!persisted && !runtime) return DEFAULT_PIECE_FX;

  const merged: PieceFxConfig = {
    ...(persisted ?? {}),
    ...(runtime ?? {}),
  };

  const enabled = merged.enabled !== false && merged.lightMode !== 'off' && merged.pyroMode !== 'off';
  const laserPattern = merged.laserPattern && merged.laserPattern !== 'inherit'
    ? merged.laserPattern
    : 'inherit';
  const lightMode: PieceLightMode = merged.lightMode ?? 'inherit';
  const pyroMode: PiecePyroMode = merged.pyroMode ?? 'inherit';

  if (laserPattern === 'blackout') {
    return {
      hasOverride: true,
      enabled: false,
      laserPattern: 'blackout',
      lightMode: 'off',
      pyroMode: 'off',
      color: sanitizeHex(merged.color),
      secondaryColor: sanitizeHex(merged.secondaryColor),
      chop: Boolean(merged.chop),
      speedMul: clampMul(merged.speedMul, 0.25, 2.5, 1),
      intensityMul: clampMul(merged.intensityMul, 0.05, 2.0, 1),
      spreadMul: clampMul(merged.spreadMul, 0.25, 2.2, 1),
    };
  }

  return {
    hasOverride: true,
    enabled,
    laserPattern,
    lightMode,
    pyroMode,
    color: sanitizeHex(merged.color),
    secondaryColor: sanitizeHex(merged.secondaryColor),
    chop: Boolean(merged.chop),
    speedMul: clampMul(merged.speedMul, 0.25, 2.5, 1),
    intensityMul: clampMul(merged.intensityMul, 0.05, 2.0, 1),
    spreadMul: clampMul(merged.spreadMul, 0.25, 2.2, 1),
  };
}

export function sanitizePieceFxPatch(raw: unknown): PieceFxConfig | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const r = raw as Record<string, unknown>;
  const out: PieceFxConfig = {};
  if (typeof r.enabled === 'boolean') out.enabled = r.enabled;
  if (typeof r.laserPattern === 'string' && r.laserPattern.trim()) {
    out.laserPattern = r.laserPattern.trim().slice(0, 32) as LaserPattern | 'inherit';
  }
  if (typeof r.lightMode === 'string' && r.lightMode.trim()) {
    out.lightMode = r.lightMode.trim().slice(0, 24) as PieceLightMode;
  }
  if (typeof r.pyroMode === 'string' && r.pyroMode.trim()) {
    out.pyroMode = r.pyroMode.trim().slice(0, 24) as PiecePyroMode;
  }
  const col = sanitizeHex(r.color);
  if (col) out.color = col;
  const sec = sanitizeHex(r.secondaryColor);
  if (sec) out.secondaryColor = sec;
  if (typeof r.chop === 'boolean') out.chop = r.chop;
  if (typeof r.speedMul === 'number' && Number.isFinite(r.speedMul)) {
    out.speedMul = clampMul(r.speedMul, 0.25, 2.5, 1);
  }
  if (typeof r.intensityMul === 'number' && Number.isFinite(r.intensityMul)) {
    out.intensityMul = clampMul(r.intensityMul, 0.05, 2.0, 1);
  }
  if (typeof r.spreadMul === 'number' && Number.isFinite(r.spreadMul)) {
    out.spreadMul = clampMul(r.spreadMul, 0.25, 2.2, 1);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function computeChopGate(time: number, speedMul = 1): number {
  const freq = 14 * Math.max(0.4, Math.min(2.2, speedMul));
  return Math.sin(time * freq) > -0.15 ? 1 : 0.03;
}
