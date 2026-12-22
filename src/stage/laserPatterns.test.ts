import test from 'node:test';
import assert from 'node:assert/strict';
import type { VoxelBlock } from '../types/stage';
import {
  ALL_LASER_PATTERNS,
  ESSENTIAL_LASER_PATTERNS,
  getLaserPatternCode,
  getLaserPatternLabel,
  getLaserPatternMeta,
  resolveRfxTargetIds,
  resolveTimelineLaserTargetCueIds,
} from './laserPatterns';

function makeBlock(id: string, type: VoxelBlock['type'], gx = 0): VoxelBlock {
  return { id, type, gx, gy: 0, gz: 0, rotY: 0 };
}

test('P1-P17 laser pattern registry has exact required priority slots and unique codes', () => {
  assert.equal(ESSENTIAL_LASER_PATTERNS.length, 8);
  assert.equal(ALL_LASER_PATTERNS.length, 17);

  assert.equal(ALL_LASER_PATTERNS[0].code, 'P1');
  assert.equal(ALL_LASER_PATTERNS[0].id, 'strobe');
  assert.equal(ALL_LASER_PATTERNS[0].essential, true);

  assert.equal(ALL_LASER_PATTERNS[1].code, 'P2');
  assert.equal(ALL_LASER_PATTERNS[1].id, 'sine_wave_sheet');
  assert.equal(ALL_LASER_PATTERNS[1].essential, true);

  assert.equal(ALL_LASER_PATTERNS[2].code, 'P3');
  assert.equal(ALL_LASER_PATTERNS[2].id, 'single_beam');
  assert.equal(ALL_LASER_PATTERNS[2].essential, true);

  const codes = new Set(ALL_LASER_PATTERNS.map((p) => p.code));
  const ids = new Set(ALL_LASER_PATTERNS.map((p) => p.id));
  assert.equal(codes.size, ALL_LASER_PATTERNS.length, 'Codes must be unique');
  assert.equal(ids.size, ALL_LASER_PATTERNS.length, 'Pattern IDs must be unique');

  assert.equal(getLaserPatternCode('strobe'), 'P1');
  assert.equal(getLaserPatternCode('sine_wave_sheet'), 'P2');
  assert.equal(getLaserPatternCode('single_beam'), 'P3');
  assert.equal(getLaserPatternCode(undefined), 'AUTO');
  assert.equal(getLaserPatternCode('blackout'), 'OFF');

  assert.equal(getLaserPatternLabel('strobe', 'en'), 'Strobe');
  assert.equal(getLaserPatternLabel('sine_wave_sheet', 'en'), 'Flatwave');
  assert.equal(getLaserPatternLabel('single_beam', 'en'), 'Laser Gun');
  assert.equal(getLaserPatternLabel('strobe', 'ar'), 'ستروب');
  assert.equal(getLaserPatternMeta('logo_text')?.code, 'P17');
});

test('resolveRfxTargetIds handles single, multi-selected lasers, all_lasers, and all_same scopes', () => {
  const blocks: VoxelBlock[] = [
    makeBlock('l1', 'kvant_spectrum', -4),
    makeBlock('l2', 'kvant_spectrum', -2),
    makeBlock('l3', 'tarm_20', 0),
    makeBlock('l4', 'kvant_architect', 2),
    makeBlock('h1', 'beam_mover', 4),
    makeBlock('h2', 'beam_mover', 6),
  ];

  // Single scope edits only active block
  assert.deepEqual(
    resolveRfxTargetIds({
      activeBlock: blocks[0],
      selectedBlockIds: ['l1', 'l2', 'l3'],
      allBlocks: blocks,
      scope: 'single',
    }),
    ['l1']
  );

  // Selected scope edits the 3 selected lasers (ignoring beam_mover if accidentally included)
  assert.deepEqual(
    resolveRfxTargetIds({
      activeBlock: blocks[0],
      selectedBlockIds: ['l1', 'l2', 'l3', 'h1'],
      allBlocks: blocks,
      scope: 'selected',
    }),
    ['l1', 'l2', 'l3']
  );

  // All lasers scope edits every laser model across stage
  assert.deepEqual(
    resolveRfxTargetIds({
      activeBlock: blocks[0],
      selectedBlockIds: ['l1'],
      allBlocks: blocks,
      scope: 'all_lasers',
    }),
    ['l1', 'l2', 'l3', 'l4']
  );

  // All same scope edits only identical block type
  assert.deepEqual(
    resolveRfxTargetIds({
      activeBlock: blocks[0],
      selectedBlockIds: ['l1'],
      allBlocks: blocks,
      scope: 'all_same',
    }),
    ['l1', 'l2']
  );

  // Non-laser selected scope matches same type only
  assert.deepEqual(
    resolveRfxTargetIds({
      activeBlock: blocks[4],
      selectedBlockIds: ['h1', 'h2', 'l1'],
      allBlocks: blocks,
      scope: 'selected',
    }),
    ['h1', 'h2']
  );
});

test('resolveTimelineLaserTargetCueIds scopes edits to 1, selected N, or all laser cues', () => {
  const cues = [
    { id: 'c1', track: 'lasers', targetBlockId: 'l1' },
    { id: 'c2', track: 'lasers', targetBlockId: 'l2' },
    { id: 'c3', track: 'lasers', targetBlockId: 'l3' },
    { id: 'c4', track: 'lasers', targetBlockId: 'l4' },
    { id: 'm1', track: 'lighting', targetBlockId: 'h1' },
  ];
  const isLaserCue = (c: (typeof cues)[number]) => c.track === 'lasers';

  assert.deepEqual(
    resolveTimelineLaserTargetCueIds({
      activeCueId: 'c1',
      selectedCueIds: ['c1', 'c2', 'c3'],
      cues,
      scope: 'single',
      isLaserCue,
    }),
    ['c1']
  );

  assert.deepEqual(
    resolveTimelineLaserTargetCueIds({
      activeCueId: 'c1',
      selectedCueIds: ['c1', 'c2', 'c3', 'm1'],
      cues,
      scope: 'selected',
      isLaserCue,
    }),
    ['c1', 'c2', 'c3']
  );

  assert.deepEqual(
    resolveTimelineLaserTargetCueIds({
      activeCueId: 'c1',
      selectedCueIds: ['c1'],
      cues,
      scope: 'all_lasers',
      isLaserCue,
    }),
    ['c1', 'c2', 'c3', 'c4']
  );
});
