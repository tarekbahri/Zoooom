import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTrackpadCursorDelta,
  clampNormalizedCoord,
  computeTwoFingerCameraDelta,
  findNewestAddedBlockId,
  resolveRemoteControllerTargetBlockId,
} from './remoteTrackpadMath';

test('clamps normalized coordinates safely inside viewport bounds', () => {
  assert.equal(clampNormalizedCoord(-0.5), 0.01);
  assert.equal(clampNormalizedCoord(1.8), 0.99);
  assert.equal(clampNormalizedCoord(0.45), 0.45);
  assert.equal(clampNormalizedCoord(Number.NaN), 0.5);
});

test('moves trackpad cursor proportionally to drag delta and sensitivity', () => {
  const next = applyTrackpadCursorDelta({ nx: 0.5, ny: 0.5 }, 40, -20, 400, 200, 1.0);
  assert.ok(Math.abs(next.nx - 0.6) < 1e-4);
  assert.ok(Math.abs(next.ny - 0.4) < 1e-4);
});

test('produces negative dZoom (zoom in) when two fingers spread apart', () => {
  const delta = computeTwoFingerCameraDelta({
    prevDistPx: 100,
    nextDistPx: 150,
    midDxPx: 0,
    midDyPx: 0,
    padWidthPx: 400,
    padHeightPx: 300,
  });
  assert.ok(delta.dZoom < 0);
  assert.equal(delta.dAzimuth, 0);
});

test('produces positive dZoom (zoom out) when two fingers pinch together', () => {
  const delta = computeTwoFingerCameraDelta({
    prevDistPx: 150,
    nextDistPx: 100,
    midDxPx: 0,
    midDyPx: 0,
    padWidthPx: 400,
    padHeightPx: 300,
  });
  assert.ok(delta.dZoom > 0);
});

test('supports two-finger orbit and pan modes cleanly', () => {
  const orbit = computeTwoFingerCameraDelta({
    prevDistPx: 120,
    nextDistPx: 120,
    midDxPx: 40,
    midDyPx: -20,
    padWidthPx: 400,
    padHeightPx: 200,
    twoFingerMode: 'orbit',
  });
  assert.ok(orbit.dAzimuth > 0);
  assert.ok(orbit.dPolar < 0);
  assert.equal(orbit.dPanX, 0);

  const pan = computeTwoFingerCameraDelta({
    prevDistPx: 120,
    nextDistPx: 120,
    midDxPx: 40,
    midDyPx: -20,
    padWidthPx: 400,
    padHeightPx: 200,
    twoFingerMode: 'pan',
  });
  assert.ok(pan.dPanX < 0);
  assert.ok(pan.dPanY < 0);
  assert.equal(pan.dAzimuth, 0);
});

test('findNewestAddedBlockId returns latest inserted block id and ignores removals', () => {
  const prev = [{ id: 'a' }, { id: 'b' }];
  assert.equal(findNewestAddedBlockId(prev, [{ id: 'a' }, { id: 'b' }, { id: 'c' }]), 'c');
  assert.equal(findNewestAddedBlockId(prev, [{ id: 'a' }]), null);
  assert.equal(findNewestAddedBlockId(prev, []), null);
});

test('resolveRemoteControllerTargetBlockId prioritizes anchor > selected > hover and ignores deleted ids', () => {
  const blocks = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];

  assert.deepEqual(
    resolveRemoteControllerTargetBlockId({
      activeAnchorBlockId: 'a',
      selectedBlockIds: ['b'],
      hoverHitBlockId: 'c',
      blocks,
    }),
    { blockId: 'a', source: 'anchor' }
  );

  assert.deepEqual(
    resolveRemoteControllerTargetBlockId({
      activeAnchorBlockId: 'deleted',
      selectedBlockIds: ['b'],
      hoverHitBlockId: 'c',
      blocks,
    }),
    { blockId: 'b', source: 'selected' }
  );

  assert.deepEqual(
    resolveRemoteControllerTargetBlockId({
      activeAnchorBlockId: null,
      selectedBlockIds: [],
      hoverHitBlockId: 'c',
      blocks,
    }),
    { blockId: 'c', source: 'hover' }
  );

  assert.deepEqual(
    resolveRemoteControllerTargetBlockId({
      activeAnchorBlockId: 'deleted',
      selectedBlockIds: ['gone'],
      hoverHitBlockId: 'also-gone',
      blocks,
    }),
    { blockId: null, source: null }
  );
});

