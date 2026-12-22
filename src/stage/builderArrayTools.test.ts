import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampRepeatCount,
  computeFloatingPopoverLayout,
  computeRepeatedBlockPlacements,
  getDefaultRepeatDirection,
} from './builderArrayTools.ts';
import { isRfxConfigurableType, findMirroredBlockIds } from './fxSetupHelpers.ts';
import type { VoxelBlock } from '../types/stage.ts';

test('getDefaultRepeatDirection picks up for vertical towers and right for horizontal spans/lights', () => {
  assert.equal(getDefaultRepeatDirection('truss_vertical'), 'up');
  assert.equal(getDefaultRepeatDirection('stage_block'), 'up');
  assert.equal(getDefaultRepeatDirection('rig_scaff_tower'), 'up');
  assert.equal(getDefaultRepeatDirection('truss_horizontal'), 'right');
  assert.equal(getDefaultRepeatDirection('led_wall'), 'right');
  assert.equal(getDefaultRepeatDirection('kvant_spectrum'), 'right');
});

test('computeRepeatedBlockPlacements stacks 9 truss towers vertically (10 total) with exact spacing and bounds safety', () => {
  const baseTower: VoxelBlock = {
    id: 'tower-0',
    type: 'truss_vertical',
    gx: -6,
    gy: 0,
    gz: -4,
    rotY: 0,
  };

  let seq = 0;
  const added = computeRepeatedBlockPlacements({
    source: baseTower,
    direction: 'up',
    count: 9,
    dims: { w: 1, h: 1, d: 1 },
    existingBlocks: [baseTower],
    createId: () => `tower-${++seq}`,
  });

  assert.equal(added.length, 9);
  assert.equal(added[0].gy, 1);
  assert.equal(added[8].gy, 9);
  assert.equal(added[8].gx, -6);
  assert.equal(added[8].gz, -4);
  assert.equal(added[0].id, 'tower-1');
  assert.equal(added[8].id, 'tower-9');

  // Clamping above MAX_BUILD_HEIGHT
  const highAdded = computeRepeatedBlockPlacements({
    source: { ...baseTower, gy: 40 },
    direction: 'up',
    count: 10,
    dims: { w: 1, h: 1, d: 1 },
    existingBlocks: [],
    createId: (idx) => `hi-${idx}`,
    maxBuildHeight: 42,
  });
  assert.equal(highAdded.length, 2);
  assert.equal(highAdded[0].gy, 41);
  assert.equal(highAdded[1].gy, 42);
});

test('computeRepeatedBlockPlacements skips occupied slots and clones LED width/height horizontally', () => {
  const led: VoxelBlock = {
    id: 'led-0',
    type: 'led_wall',
    gx: 0,
    gy: 1,
    gz: -5,
    rotY: 0,
    ledW: 4,
    ledH: 2,
  };
  const blocker: VoxelBlock = {
    id: 'led-existing',
    type: 'led_wall',
    gx: 4,
    gy: 1,
    gz: -5,
    rotY: 0,
    ledW: 4,
    ledH: 2,
  };

  const added = computeRepeatedBlockPlacements({
    source: led,
    direction: 'right',
    count: 3,
    dims: { w: 4, h: 2, d: 0.4 },
    existingBlocks: [led, blocker],
    createId: (i) => `led-rep-${i}`,
  });

  // x=4 skipped because occupied; x=8 and x=12 added
  assert.equal(added.length, 2);
  assert.equal(added[0].gx, 8);
  assert.equal(added[1].gx, 12);
  assert.equal(added[0].ledW, 4);
  assert.equal(clampRepeatCount(99), 24);
  assert.equal(clampRepeatCount(0), 1);
});

test('isRfxConfigurableType distinguishes stage structures from lasers/lights/LED/pyro/atmos', () => {
  assert.equal(isRfxConfigurableType('truss_vertical'), false);
  assert.equal(isRfxConfigurableType('stage_block'), false);
  assert.equal(isRfxConfigurableType('mojo_barrier'), false);
  assert.equal(isRfxConfigurableType('kvant_spectrum'), true);
  assert.equal(isRfxConfigurableType('beam_mover'), true);
  assert.equal(isRfxConfigurableType('led_wall'), true);
  assert.equal(isRfxConfigurableType('pyro_mortar_rack'), true);
  assert.equal(isRfxConfigurableType('flame_cannon'), true);
  assert.equal(isRfxConfigurableType('cryo_jet'), true);
  assert.equal(isRfxConfigurableType('haze_machine'), true);

  const leftLaser: VoxelBlock = {
    id: 'l1',
    type: 'kvant_spectrum',
    gx: -8,
    gy: 4,
    gz: -2,
    rotY: 0,
  };
  const rightLaser: VoxelBlock = {
    id: 'r1',
    type: 'kvant_spectrum',
    gx: 8,
    gy: 4,
    gz: -2,
    rotY: 0,
  };
  assert.deepEqual(findMirroredBlockIds(leftLaser, [leftLaser, rightLaser]), ['r1']);
});

test('computeFloatingPopoverLayout opens upward by default and clamps horizontally on mobile', () => {
  // Desktop ground truss: plenty of space above -> opens upward ('top'), no horizontal shift
  const desktopGround = computeFloatingPopoverLayout({
    barLeft: 180,
    barTop: 420,
    barBottom: 456,
    popoverWidth: 252,
    popoverHeight: 235,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(desktopGround.placement, 'top');
  assert.equal(desktopGround.shiftX, 0);

  // Mobile right-side fixture -> opens upward and shifts left so it stays inside 390px viewport
  const mobileRight = computeFloatingPopoverLayout({
    barLeft: 210,
    barTop: 440,
    barBottom: 476,
    popoverWidth: 252,
    popoverHeight: 235,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(mobileRight.placement, 'top');
  assert.equal(mobileRight.shiftX, -84);

  // Very high ceiling truss right under top bar -> safe bottom fallback instead of clipping off-screen
  const ceilingTruss = computeFloatingPopoverLayout({
    barLeft: 300,
    barTop: 80,
    barBottom: 116,
    popoverWidth: 252,
    popoverHeight: 235,
    viewportWidth: 1440,
    viewportHeight: 900,
  });
  assert.equal(ceilingTruss.placement, 'bottom');
});

