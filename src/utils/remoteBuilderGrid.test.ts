import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findBlockAtGridPoint,
  getRemoteCategoryColors,
  pointerToGridCoords,
  snapCoordToGrid,
} from './remoteBuilderGrid';
import type { VoxelBlock } from '../types/stage';

test('snapCoordToGrid snaps cleanly and clamps to stage extent', () => {
  assert.equal(snapCoordToGrid(2.4, 1), 2);
  assert.equal(snapCoordToGrid(2.4, 0.5), 2.5);
  assert.equal(snapCoordToGrid(-30, 1, 24), -24);
  assert.equal(snapCoordToGrid(40, 1, 24), 24);
});

test('pointerToGridCoords maps canvas coordinates accurately around view center', () => {
  const rect = { left: 100, top: 50, width: 400, height: 400 };
  const center = pointerToGridCoords({
    clientX: 300,
    clientY: 250,
    rect,
    viewCenterX: 0,
    viewCenterZ: 0,
    halfSpanX: 16,
    halfSpanZ: 16,
    snapStep: 1,
  });
  assert.deepEqual(center, { gx: 0, gz: 0 });

  const shifted = pointerToGridCoords({
    clientX: 400,
    clientY: 150,
    rect,
    viewCenterX: 2,
    viewCenterZ: -2,
    halfSpanX: 16,
    halfSpanZ: 16,
    snapStep: 0.5,
  });
  assert.deepEqual(shifted, { gx: 10, gz: -10 });
});

test('findBlockAtGridPoint prefers fixtures matching active elevation layer', () => {
  const blocks: VoxelBlock[] = [
    { id: 'ground', type: 'stage_block', gx: 2, gy: 0, gz: -2, rotY: 0 },
    { id: 'truss', type: 'kvant_spectrum', gx: 2, gy: 6, gz: -2, rotY: 0 },
  ];

  assert.equal(findBlockAtGridPoint(blocks, 2.2, -1.9, 6)?.id, 'truss');
  assert.equal(findBlockAtGridPoint(blocks, 2.2, -1.9, 0)?.id, 'ground');
  assert.equal(findBlockAtGridPoint(blocks, 18, 18, 0), null);
});

test('getRemoteCategoryColors assigns distinct palettes across categories', () => {
  const laser = getRemoteCategoryColors('kvant_spectrum');
  const stage = getRemoteCategoryColors('stage_block');
  assert.notEqual(laser.stroke, stage.stroke);
});
