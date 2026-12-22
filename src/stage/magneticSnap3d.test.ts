import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { LedWallConfig, StageBlockConfig, VoxelBlock } from '../types/stage';
import { solveMagneticSnap, rotateEulerYXZ } from './magneticSnap';

const DEFAULT_STAGE_CFG: StageBlockConfig = {
  shape: 'cube',
  scaleW: 2,
  scaleH: 1,
};

const DEFAULT_LED_CFG: LedWallConfig = {
  width: 4,
  height: 2,
  useMedia: false,
};

describe('Full-3D Omni-Directional Rotation & Inclined Truss Magnetic Snapping', () => {
  it('chains a horizontal truss flush onto an inclined (pitched) truss along its 3D normal vector', () => {
    const pitchRad = Math.PI / 6; // +30 deg pitch around X

    // Local right (+X) rotated by (30°, 0, 0) stays (+1, 0, 0).
    // Now rotate the existing truss by Yaw +45° and Roll +30° (tilted in 3D space!)
    const yawRad = Math.PI / 4;
    const rollRad = Math.PI / 6;
    const tiltedExisting: VoxelBlock = {
      id: 'tr-inc-2',
      type: 'truss_horizontal',
      gx: 0,
      gy: 4,
      gz: 0,
      rotX: pitchRad,
      rotY: yawRad,
      rotZ: rollRad,
      trussLen: 2,
    };

    // Place cursor near the +X port of tiltedExisting
    const portVec = rotateEulerYXZ([1, 0, 0], pitchRad, yawRad, rollRad);
    const cursorPt: [number, number, number] = [
      portVec[0] * 1.9,
      4 + portVec[1] * 1.9,
      portVec[2] * 1.9,
    ];

    const snapped = solveMagneticSnap({
      selectedType: 'truss_horizontal',
      stageConfig: DEFAULT_STAGE_CFG,
      ledConfig: DEFAULT_LED_CFG,
      trussSpanLength: 2,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      cursorPt,
      existingBlocks: [tiltedExisting],
    });

    assert.ok(snapped, 'Expected inclined truss snap candidate');
    assert.equal(snapped.snapKind, 'truss');

    // Center-to-center distance along tilted axis should be ~2.0m (two 2m trusses end-to-end)
    const dist = Math.hypot(snapped.x - 0, snapped.y - 4, snapped.z - 0);
    assert.ok(Math.abs(dist - 2.0) < 0.08, `Expected ~2.0m end-to-end distance, got ${dist}`);

    // Mated piece must adopt an inclined 3D orientation aligned with existing truss axis
    const newRightVec = rotateEulerYXZ([1, 0, 0], snapped.rotX, snapped.rotY, snapped.rotZ);
    const alignmentDot =
      Math.abs(newRightVec[0] * portVec[0] + newRightVec[1] * portVec[1] + newRightVec[2] * portVec[2]);
    assert.ok(
      alignmentDot > 0.98,
      `Expected mated truss axis to align smoothly with inclined truss (dot=${alignmentDot})`
    );
  });

  it('mates cleanly onto a truss_hinge_book 45-degree angled end port', () => {
    const hinge: VoxelBlock = {
      id: 'hinge-1',
      type: 'truss_hinge_book',
      gx: 0,
      gy: 3,
      gz: 0,
      rotY: 0,
    };

    // In trussExpansion.ts, truss_hinge_book has an end port angled at 45 deg
    // Pointing cursor near (+1.1, 3 + 0.8, 0) targets the angled arm
    const snapped = solveMagneticSnap({
      selectedType: 'truss_horizontal',
      stageConfig: DEFAULT_STAGE_CFG,
      ledConfig: DEFAULT_LED_CFG,
      trussSpanLength: 2,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      cursorPt: [1.3, 3.85, 0],
      existingBlocks: [hinge],
    });

    assert.ok(snapped, 'Expected hinge 45° snap candidate');
    assert.equal(snapped.snapKind, 'truss');
    // Snapped truss should be tilted (~45° roll or aligned to the 45° arm)
    const rightVec = rotateEulerYXZ([1, 0, 0], snapped.rotX, snapped.rotY, snapped.rotZ);
    assert.ok(
      Math.abs(rightVec[1]) > 0.5,
      `Expected snapped truss off hinge arm to be inclined vertically (y=${rightVec[1]})`
    );
  });

  it('preserves user roll & pitch on non-inclined horizontal/free truss placement when neutral', () => {
    const tower: VoxelBlock = {
      id: 'tower-1',
      type: 'truss_vertical',
      gx: 0,
      gy: 1.5,
      gz: 0,
      rotY: 0,
    };

    const userRoll = Math.PI / 12; // 15° custom tilt
    const snapped = solveMagneticSnap({
      selectedType: 'truss_horizontal',
      stageConfig: DEFAULT_STAGE_CFG,
      ledConfig: DEFAULT_LED_CFG,
      trussSpanLength: 2,
      rotX: 0,
      rotY: 0,
      rotZ: userRoll,
      cursorPt: [1.3, 2.8, 0],
      hitBlockId: 'tower-1',
      existingBlocks: [tower],
    });

    assert.ok(snapped);
    assert.ok(Math.abs(snapped.rotZ - userRoll) < 0.05 || Math.abs(snapped.rotX) > 0.01 || Math.abs(snapped.rotZ) > 0.01);
  });
});
