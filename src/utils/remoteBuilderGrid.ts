import { CATALOG_ITEMS, type BlockType, type BuilderCategory, type VoxelBlock } from '../types/stage';

export const STAGE_GRID_EXTENT = 24;
export const REMOTE_ELEVATION_PRESETS = [0, 1, 2, 4, 6, 8, 10] as const;

export function clampGridExtent(value: number, maxExtent = STAGE_GRID_EXTENT): number {
  return Math.max(-maxExtent, Math.min(maxExtent, value));
}

export function snapCoordToGrid(
  value: number,
  step = 1,
  maxExtent = STAGE_GRID_EXTENT
): number {
  const safeStep = step > 0 ? step : 1;
  const snapped = Math.round(value / safeStep) * safeStep;
  return Number(clampGridExtent(snapped, maxExtent).toFixed(2));
}

export function pointerToGridCoords(params: {
  clientX: number;
  clientY: number;
  rect: { left: number; top: number; width: number; height: number };
  viewCenterX: number;
  viewCenterZ: number;
  halfSpanX: number;
  halfSpanZ: number;
  snapStep?: number;
  maxExtent?: number;
}): { gx: number; gz: number } {
  const {
    clientX,
    clientY,
    rect,
    viewCenterX,
    viewCenterZ,
    halfSpanX,
    halfSpanZ,
    snapStep = 1,
    maxExtent = STAGE_GRID_EXTENT,
  } = params;
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const nx = (clientX - rect.left) / width;
  const nz = (clientY - rect.top) / height;
  const worldX = viewCenterX + (nx - 0.5) * 2 * halfSpanX;
  const worldZ = viewCenterZ + (nz - 0.5) * 2 * halfSpanZ;
  return {
    gx: snapCoordToGrid(worldX, snapStep, maxExtent),
    gz: snapCoordToGrid(worldZ, snapStep, maxExtent),
  };
}

export function findBlockAtGridPoint(
  blocks: VoxelBlock[],
  gx: number,
  gz: number,
  activeLayerY: number,
  toleranceMeters = 1.6
): VoxelBlock | null {
  const maxDistSq = toleranceMeters * toleranceMeters;
  let bestOnLayer: VoxelBlock | null = null;
  let bestOnLayerDist = Infinity;
  let bestAnyLayer: VoxelBlock | null = null;
  let bestAnyLayerDist = Infinity;

  for (const b of blocks) {
    const dx = b.gx - gx;
    const dz = b.gz - gz;
    const distSq = dx * dx + dz * dz;
    if (distSq > maxDistSq) continue;
    if (Math.abs(b.gy - activeLayerY) <= 1.25) {
      if (distSq < bestOnLayerDist) {
        bestOnLayerDist = distSq;
        bestOnLayer = b;
      }
    } else if (distSq < bestAnyLayerDist) {
      bestAnyLayerDist = distSq;
      bestAnyLayer = b;
    }
  }

  return bestOnLayer ?? bestAnyLayer;
}

const CATEGORY_COLOR_MAP: Record<
  BuilderCategory,
  { fill: string; stroke: string; text: string }
> = {
  'Stage & LED': {
    fill: 'rgba(14, 165, 233, 0.28)',
    stroke: '#38bdf8',
    text: '#bae6fd',
  },
  Rigging: {
    fill: 'rgba(148, 163, 184, 0.25)',
    stroke: '#cbd5e1',
    text: '#f1f5f9',
  },
  'Pro Audio': {
    fill: 'rgba(16, 185, 129, 0.28)',
    stroke: '#34d399',
    text: '#a7f3d0',
  },
  'Pro Lasers': {
    fill: 'rgba(34, 211, 238, 0.30)',
    stroke: '#22d3ee',
    text: '#a5f3fc',
  },
  'Lighting & FX': {
    fill: 'rgba(245, 158, 11, 0.28)',
    stroke: '#fbbf24',
    text: '#fde68a',
  },
  'Control Hubs': {
    fill: 'rgba(139, 92, 246, 0.28)',
    stroke: '#a78bfa',
    text: '#ddd6fe',
  },
  'Crowd & Barriers': {
    fill: 'rgba(168, 85, 247, 0.28)',
    stroke: '#c084fc',
    text: '#e9d5ff',
  },
};

const BLOCK_CATEGORY_LOOKUP = new Map<BlockType, BuilderCategory>(
  CATALOG_ITEMS.map((item) => [item.type, item.category])
);

const BLOCK_SHORT_LABEL_LOOKUP = new Map<BlockType, string>(
  CATALOG_ITEMS.map((item) => [item.type, item.shortLabel])
);

export function getRemoteCategoryColors(type: BlockType): {
  fill: string;
  stroke: string;
  text: string;
} {
  const cat = BLOCK_CATEGORY_LOOKUP.get(type) ?? 'Stage & LED';
  return CATEGORY_COLOR_MAP[cat];
}

export function getRemoteShortLabel(type: BlockType): string {
  return BLOCK_SHORT_LABEL_LOOKUP.get(type) ?? type;
}
