import { createDefaultCalibration, type VoxelBlock } from '../types/stage';

export interface FocusPoint {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  color: string;
}

export const DEFAULT_FOCUS_POINTS: readonly FocusPoint[] = [
  { id: 'fp_dj_center', name: 'DJ Booth Center', x: 0, y: 1.8, z: -2.0, color: '#22d3ee' },
  { id: 'fp_lead_vocal', name: 'Lead Vocal', x: 0, y: 1.65, z: 0.8, color: '#f472b6' },
  { id: 'fp_catwalk', name: 'Front Catwalk', x: 0, y: 1.4, z: 4.5, color: '#facc15' },
  { id: 'fp_crowd_pit', name: 'Crowd Pit Center', x: 0, y: 1.5, z: 9.0, color: '#34d399' },
  { id: 'fp_midair_cross', name: 'Mid-Air Cross', x: 0, y: 5.5, z: 2.5, color: '#a78bfa' },
  { id: 'fp_stage_left', name: 'Stage Left Wing', x: -6.0, y: 1.7, z: -1.0, color: '#fb923c' },
  { id: 'fp_stage_right', name: 'Stage Right Wing', x: 6.0, y: 1.7, z: -1.0, color: '#60a5fa' },
];

export interface AimSolution {
  yawDeg: number;
  pitchDeg: number;
  panNorm: number;
  tiltNorm: number;
  distanceM: number;
}

export function clampPanTiltDeg(
  panDeg: number,
  tiltDeg: number,
  panLimitDeg = 270,
  tiltLimitDeg = 135
): { panDeg: number; tiltDeg: number } {
  return {
    panDeg: Math.max(-panLimitDeg, Math.min(panLimitDeg, Math.round(panDeg * 10) / 10)),
    tiltDeg: Math.max(-tiltLimitDeg, Math.min(tiltLimitDeg, Math.round(tiltDeg * 10) / 10)),
  };
}

/**
 * Computes realistic horizontal yaw and vertical pitch angles from a fixture position
 * to a 3D Focus Point in CDBPRO's right-handed world space (+Z toward audience).
 */
export function computeAimTowardFocusPoint(
  fixturePos: { x: number; y: number; z: number },
  target: { x: number; y: number; z: number }
): AimSolution {
  const dx = target.x - fixturePos.x;
  const dy = target.y - fixturePos.y;
  const dz = target.z - fixturePos.z;
  const horizDist = Math.hypot(dx, dz);
  const distanceM = Math.hypot(dx, dy, dz);

  const yawRad = Math.atan2(dx, dz);
  const pitchRad = Math.atan2(dy, Math.max(0.001, horizDist));

  const yawDeg = Math.round(((yawRad * 180) / Math.PI) * 10) / 10;
  const pitchDeg = Math.round(((pitchRad * 180) / Math.PI) * 10) / 10;

  return {
    yawDeg,
    pitchDeg,
    panNorm: Math.max(-1, Math.min(1, yawDeg / 180)),
    tiltNorm: Math.max(-1, Math.min(1, pitchDeg / 90)),
    distanceM: Math.round(distanceM * 100) / 100,
  };
}

/**
 * Aims a single fixture block toward a Focus Point using its calibration offsets,
 * respecting standard touring pan/tilt mechanical limits.
 */
export function aimBlockAtFocusPoint(block: VoxelBlock, target: FocusPoint): VoxelBlock {
  const aim = computeAimTowardFocusPoint(
    { x: block.gx, y: block.gy, z: block.gz },
    target
  );
  const relativePan = aim.yawDeg - (block.rotY ?? 0);
  const clamped = clampPanTiltDeg(relativePan, aim.pitchDeg);
  const panOffset = Math.max(-1, Math.min(1, Math.round((clamped.panDeg / 180) * 1000) / 1000));
  const tiltOffset = Math.max(-1, Math.min(1, Math.round((clamped.tiltDeg / 90) * 1000) / 1000));
  return {
    ...block,
    calibration: {
      ...createDefaultCalibration(block.type),
      ...(block.calibration ?? {}),
      panOffset,
      tiltOffset,
    },
  };
}
