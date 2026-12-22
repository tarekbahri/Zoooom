import {
  GRID_HALF_EXTENT,
  MAX_BUILD_HEIGHT,
  type BlockType,
  type VoxelBlock,
} from '../types/stage';

export type RepeatDirection = 'up' | 'down' | 'left' | 'right' | 'forward' | 'back';

export interface BlockDimensionsLike {
  w: number;
  h: number;
  d: number;
}

const VERTICAL_FIRST_TYPES = new Set<BlockType>([
  'truss_vertical',
  'truss_spiral_tower',
  'truss_corner',
  'rig_scaff_tower',
  'rig_sleeve_block',
  'rig_concrete_ballast',
  'rig_water_ballast',
  'stage_block',
  'stage_round_riser',
  'stage_hex_deck',
  'stage_stairs_pro',
  'chain_hoist',
]);

export function getDefaultRepeatDirection(type: BlockType): RepeatDirection {
  if (VERTICAL_FIRST_TYPES.has(type)) return 'up';
  return 'right';
}

export function getRepeatStepAxis(
  direction: RepeatDirection,
  dims: BlockDimensionsLike
): { dx: number; dy: number; dz: number } {
  const stepX = Math.max(0.5, Number.isFinite(dims.w) ? dims.w : 1);
  const stepY = Math.max(0.25, Number.isFinite(dims.h) ? dims.h : 1);
  const stepZ = Math.max(0.5, Number.isFinite(dims.d) ? dims.d : 1);

  switch (direction) {
    case 'up':
      return { dx: 0, dy: stepY, dz: 0 };
    case 'down':
      return { dx: 0, dy: -stepY, dz: 0 };
    case 'left':
      return { dx: -stepX, dy: 0, dz: 0 };
    case 'right':
      return { dx: stepX, dy: 0, dz: 0 };
    case 'forward':
      return { dx: 0, dy: 0, dz: -stepZ };
    case 'back':
      return { dx: 0, dy: 0, dz: stepZ };
  }
}

export function clampRepeatCount(count: number): number {
  if (!Number.isFinite(count)) return 1;
  return Math.max(1, Math.min(24, Math.round(count)));
}

export interface ComputeRepeatedBlocksParams {
  source: VoxelBlock;
  direction: RepeatDirection;
  count: number;
  dims: BlockDimensionsLike;
  existingBlocks: readonly VoxelBlock[];
  createId: (index: number) => string;
  halfExtent?: number;
  maxBuildHeight?: number;
}

/**
 * Generates `count` repeated/stacked copies of `source` along `direction`
 * with flush offset spacing based on `dims`, respecting grid & height limits
 * and skipping already-occupied coordinates.
 */
export function computeRepeatedBlockPlacements(
  params: ComputeRepeatedBlocksParams
): VoxelBlock[] {
  const {
    source,
    direction,
    count,
    dims,
    existingBlocks,
    createId,
    halfExtent = GRID_HALF_EXTENT,
    maxBuildHeight = MAX_BUILD_HEIGHT,
  } = params;

  const safeCount = clampRepeatCount(count);
  const step = getRepeatStepAxis(direction, dims);
  const additions: VoxelBlock[] = [];
  const roundCoord = (n: number) => Number(n.toFixed(4));

  const isOccupied = (gx: number, gy: number, gz: number) => {
    for (const b of existingBlocks) {
      if (
        Math.abs(b.gx - gx) < 0.06 &&
        Math.abs(b.gy - gy) < 0.06 &&
        Math.abs(b.gz - gz) < 0.06
      ) {
        return true;
      }
    }
    for (const b of additions) {
      if (
        Math.abs(b.gx - gx) < 0.06 &&
        Math.abs(b.gy - gy) < 0.06 &&
        Math.abs(b.gz - gz) < 0.06
      ) {
        return true;
      }
    }
    return false;
  };

  for (let i = 1; i <= safeCount; i++) {
    const gx = roundCoord(source.gx + step.dx * i);
    const gy = roundCoord(source.gy + step.dy * i);
    const gz = roundCoord(source.gz + step.dz * i);

    if (
      Math.abs(gx) > halfExtent ||
      Math.abs(gz) > halfExtent ||
      gy < 0 ||
      gy > maxBuildHeight
    ) {
      break;
    }

    if (isOccupied(gx, gy, gz)) {
      continue;
    }

    const clone: VoxelBlock = {
      ...source,
      id: createId(additions.length),
      gx,
      gy,
      gz,
      ...(source.calibration ? { calibration: { ...source.calibration } } : {}),
      ...(source.fxConfig ? { fxConfig: { ...source.fxConfig } } : {}),
    };
    additions.push(clone);
  }

  return additions;
}

export interface FloatingPopoverLayoutInput {
  barLeft: number;
  barTop: number;
  barBottom: number;
  popoverWidth: number;
  popoverHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  margin?: number;
  gap?: number;
}

export interface FloatingPopoverPlacement {
  placement: 'top' | 'bottom';
  shiftX: number;
}

/**
 * Computes upward-first placement and horizontal viewport clamping for the
 * floating +*| array popover so it always opens above the action bar unless
 * insufficient vertical space forces a downward fallback.
 */
export function computeFloatingPopoverLayout(
  input: FloatingPopoverLayoutInput
): FloatingPopoverPlacement {
  const margin = input.margin ?? 12;
  const gap = input.gap ?? 6;
  const safeTopSpace = input.barTop - margin;
  const safeBottomSpace = input.viewportHeight - input.barBottom - margin;
  const neededHeight = input.popoverHeight + gap;

  const placement: 'top' | 'bottom' =
    safeTopSpace >= neededHeight || safeTopSpace >= safeBottomSpace ? 'top' : 'bottom';

  let shiftX = 0;
  const maxRight = input.viewportWidth - margin;
  if (input.barLeft + input.popoverWidth > maxRight) {
    shiftX = maxRight - (input.barLeft + input.popoverWidth);
  }
  if (input.barLeft + shiftX < margin) {
    shiftX = margin - input.barLeft;
  }

  return {
    placement,
    shiftX: Math.round(shiftX),
  };
}

