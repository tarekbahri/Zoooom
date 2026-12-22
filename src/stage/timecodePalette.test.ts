import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CUE_PALETTE_CATEGORIES,
  CUE_PALETTE_ITEMS,
  buildCueFromPaletteItem,
  computeOverlayAnchorPosition,
  durationUnitToSec,
  getCueEnvelopeSvgPaths,
  getPaletteItemsByCategory,
  inferCueEnvelope,
  secToDurationUnit,
  snapDroppedTimeSec,
} from './timecodePalette';
import {
  buildDisplayTimecodeTracks,
  buildPresetFestivalIntroShow,
  evaluateTimecodeFrameAtTime,
  extractStageTimecodeTracks,
  parseTimecodeShowJson,
  type StageTimecodeTrack,
} from '../utils/timecodeEngine';
import type { ConsoleState } from '../types/stage';

test('cue palette covers all 6 required categories with unique IDs', () => {
  const expected = ['laser_beams', 'waves', 'kaleidoscope', 'strobe', 'blinders', 'color_sweeps'];
  assert.deepEqual(
    CUE_PALETTE_CATEGORIES.map((c) => c.id),
    expected
  );
  const ids = new Set<string>();
  for (const cat of expected) {
    const items = getPaletteItemsByCategory(cat as (typeof CUE_PALETTE_CATEGORIES)[number]['id']);
    assert.ok(items.length >= 3, `Expected >= 3 items in ${cat}, got ${items.length}`);
    for (const item of items) {
      assert.equal(ids.has(item.id), false, `Duplicate palette item id: ${item.id}`);
      ids.add(item.id);
    }
  }
});

test('buildCueFromPaletteItem snaps time and adapts laser/light payload to target track', () => {
  const laserTrack: StageTimecodeTrack = {
    key: 'block-l1',
    trackId: 'lasers',
    blockId: 'l1',
    label: 'Clubmax 24 #1',
    shortLabel: 'LSR #1',
    accent: '#22d3ee',
    fxCategory: 'laser',
  };
  const lightTrack: StageTimecodeTrack = {
    key: 'block-b1',
    trackId: 'lighting',
    blockId: 'b1',
    label: 'Blinder #1',
    shortLabel: 'BLD #1',
    accent: '#fb923c',
    fxCategory: 'light',
  };

  const laserStrobe = CUE_PALETTE_ITEMS.find((i) => i.id === 'pal_laser_strobe')!;
  const cueL = buildCueFromPaletteItem(laserStrobe, laserTrack, 2.09, 120, 32, true, 'test-l');
  assert.equal(cueL.timeSec, 2);
  assert.equal(cueL.targetBlockId, 'l1');
  assert.equal(cueL.pieceFx?.laserPattern, 'strobe');
  assert.equal(inferCueEnvelope(cueL), 'strobe_gate');

  const cueLight = buildCueFromPaletteItem(laserStrobe, lightTrack, 4.1, 120, 32, true, 'test-b');
  assert.equal(cueLight.targetBlockId, 'b1');
  assert.equal(cueLight.pieceFx?.laserPattern, undefined);
  assert.equal(cueLight.pieceFx?.lightMode, 'strobe');
});

test('snapDroppedTimeSec clamps to show bounds and respects snapEnabled toggle', () => {
  assert.equal(snapDroppedTimeSec(31.5, 120, 32, true, 2), 30);
  assert.equal(snapDroppedTimeSec(-1, 120, 32, true, 2), 0);
  assert.equal(snapDroppedTimeSec(1.37, 120, 32, false, 2), 1.35);
});

test('duration conversions accurately map sec, ms, and beats at given BPM', () => {
  assert.equal(secToDurationUnit(2.5, 120, 'ms'), 2500);
  assert.equal(durationUnitToSec(2500, 120, 'ms'), 2.5);
  assert.equal(secToDurationUnit(2, 120, 'beats'), 4);
  assert.equal(durationUnitToSec(4, 120, 'beats'), 2);
  assert.equal(secToDurationUnit(1.25, 128, 'sec'), 1.25);
});

test('getCueEnvelopeSvgPaths and computeOverlayAnchorPosition return safe geometry', () => {
  const paths = getCueEnvelopeSvgPaths('wave');
  assert.ok(paths.line.length > 10 && paths.fill.length > 10);

  // Near top edge: flips below cue block and stays inside viewport horizontally
  const posTop = computeOverlayAnchorPosition(
    { left: 2, top: 8, width: 60, height: 28 },
    390,
    844,
    148,
    68
  );
  assert.ok(posTop.left >= 10 && posTop.top >= 40);

  // Near right edge: clamps right
  const posRight = computeOverlayAnchorPosition(
    { left: 370, top: 400, width: 40, height: 28 },
    390,
    844,
    148,
    68
  );
  assert.ok(posRight.left <= 390 - 148 - 10);
});

test('buildDisplayTimecodeTracks exposes every cue category on an empty stage without breaking extractStageTimecodeTracks', () => {
  const show = buildPresetFestivalIntroShow();
  const rawOnlyPlaced = extractStageTimecodeTracks([], false);
  assert.equal(rawOnlyPlaced.length, 0);

  const stageTracks = extractStageTimecodeTracks([], true);
  const displayTracks = buildDisplayTimecodeTracks(stageTracks, show.cues);

  const presentTrackIds = new Set(displayTracks.map((t) => t.trackId));
  for (const cue of show.cues) {
    assert.ok(
      presentTrackIds.has(cue.track),
      `Expected track ${cue.track} to be visible for cue ${cue.label}`
    );
  }
  assert.ok(displayTracks.some((t) => t.trackId === 'lasers'));
  assert.ok(displayTracks.some((t) => t.trackId === 'lighting'));
});

test('mutedZoneKeys mutes matching per-fixture and channel cues and round-trips via JSON', () => {
  const show = buildPresetFestivalIntroShow();
  const sampleBase = {
    masterPower: true,
    activeGroups: {
      allLasers: true,
      ivlCurtains: true,
      skyLasers: true,
      beamBars: true,
      movingHeads: true,
      ledWall: true,
    },
    dmxGroups: { A: true, B: true, C: true, D: true },
  } as unknown as ConsoleState;

  // Add a per-block cue on laser-1
  const showWithBlock = {
    ...show,
    mutedZoneKeys: ['laser-1', 'zone:lasers'],
    cues: [
      {
        id: 'c-l1',
        timeSec: 0,
        durationSec: 4,
        track: 'lasers' as const,
        action: 'laser_pattern' as const,
        label: 'L1 Beam',
        color: '#22d3ee',
        targetBlockId: 'laser-1',
        pieceFx: { enabled: true, laserPattern: 'fan' as const },
      },
      {
        id: 'c-l2',
        timeSec: 0,
        durationSec: 4,
        track: 'lasers' as const,
        action: 'laser_pattern' as const,
        label: 'Global Laser',
        color: '#06b6d4',
        consolePatch: { laserPattern: 'tunnel' as const },
      },
    ],
  };

  const evalMuted = evaluateTimecodeFrameAtTime(showWithBlock, 1, sampleBase);
  assert.equal(evalMuted.blockFxOverrides['laser-1']?.enabled, false);
  assert.equal(evalMuted.patch.laserPattern, undefined);

  const parsed = parseTimecodeShowJson(JSON.stringify(showWithBlock));
  assert.deepEqual(parsed?.mutedZoneKeys, ['laser-1', 'zone:lasers']);

  const unmuted = { ...showWithBlock, mutedZoneKeys: [] };
  const evalActive = evaluateTimecodeFrameAtTime(unmuted, 1, sampleBase);
  assert.equal(evalActive.blockFxOverrides['laser-1']?.enabled, true);
  assert.equal(evalActive.patch.laserPattern, 'tunnel');
});

test('independent flame cannon cues fire strictly per unit without global spillover', () => {
  const sampleBase = {
    masterPower: true,
    masterDimmer: 1,
    activeGroups: { skyLasers: true, beamBars: true, movingHeads: true, ledWall: true },
    dmxGroups: { A: true, B: true, C: true, D: true },
  } as unknown as ConsoleState;

  const blocks = [
    { id: 'cannon-1', type: 'flame_cannon', gx: -3, gy: 0, gz: 0, rotY: 0 },
    { id: 'cannon-2', type: 'flame_cannon', gx: 3, gy: 0, gz: 0, rotY: 0 },
  ] as unknown as Parameters<typeof evaluateTimecodeFrameAtTime>[3];

  const show = {
    ...buildPresetFestivalIntroShow(),
    cues: [
      {
        id: 'fc-1-on',
        timeSec: 0,
        durationSec: 4,
        track: 'fx' as const,
        action: 'console_patch' as const,
        label: 'Cannon 1 Fire',
        color: '#f97316',
        targetBlockId: 'cannon-1',
        pieceFx: { enabled: true },
      },
    ],
  };

  const singleEval = evaluateTimecodeFrameAtTime(show, 1, sampleBase, blocks);
  // Global flame holds must stay FALSE so cannon-2 does NOT fire with cannon-1
  assert.equal(singleEval.patch.flameCannonHold, false);
  assert.equal(singleEval.patch.flamesBurst, false);
  assert.equal(singleEval.blockFxOverrides['cannon-1']?.enabled, true);
  assert.equal(singleEval.blockFxOverrides['cannon-1']?.pyroMode, 'active');
  assert.equal(singleEval.blockFxOverrides['cannon-2'], undefined);

  // Even with a global Flames cue active, an explicit OFF cue on cannon-2 isolates it
  const showGlobalPlusOff = {
    ...show,
    cues: [
      {
        id: 'global-flame',
        timeSec: 0,
        durationSec: 4,
        track: 'fx' as const,
        action: 'console_patch' as const,
        label: 'All Flames',
        color: '#f97316',
        consolePatch: { flamesBurst: true, flameCannonHold: true },
      },
      {
        id: 'fc-2-off',
        timeSec: 0,
        durationSec: 4,
        track: 'fx' as const,
        action: 'console_patch' as const,
        label: 'Cannon 2 OFF',
        color: '#ef4444',
        targetBlockId: 'cannon-2',
        pieceFx: { enabled: false, pyroMode: 'off' as const },
      },
    ],
  };
  const globalEval = evaluateTimecodeFrameAtTime(showGlobalPlusOff, 1, sampleBase, blocks);
  assert.equal(globalEval.patch.flameCannonHold, true);
  assert.equal(globalEval.blockFxOverrides['cannon-2']?.enabled, false);
  assert.equal(globalEval.blockFxOverrides['cannon-2']?.pyroMode, 'off');

  // A future cue on cannon-1 must NOT silence cannon-1 during an active global Flame Cannon cue
  const showGlobalPlusFutureCue = {
    ...show,
    cues: [
      {
        id: 'global-flame-early',
        timeSec: 0,
        durationSec: 4,
        track: 'fx' as const,
        action: 'console_patch' as const,
        label: 'All Flames',
        color: '#f97316',
        consolePatch: { flameCannonHold: true },
      },
      {
        id: 'fc-1-later',
        timeSec: 10,
        durationSec: 3,
        track: 'fx' as const,
        action: 'console_patch' as const,
        label: 'Cannon 1 Solo',
        color: '#f97316',
        targetBlockId: 'cannon-1',
        pieceFx: { enabled: true, pyroMode: 'active' as const },
      },
    ],
  };
  const globalWithFuture = evaluateTimecodeFrameAtTime(showGlobalPlusFutureCue, 1, sampleBase, blocks);
  assert.equal(globalWithFuture.patch.flameCannonHold, true);
  assert.equal(globalWithFuture.blockFxOverrides['cannon-1'], undefined);

  // Even when blocks list is empty, an active fx-track unit cue still defaults pyroMode to active
  const noBlocksEval = evaluateTimecodeFrameAtTime(show, 1, sampleBase, []);
  assert.equal(noBlocksEval.blockFxOverrides['cannon-1']?.enabled, true);
  assert.equal(noBlocksEval.blockFxOverrides['cannon-1']?.pyroMode, 'active');

  // Dropping any Cue Palette item onto a flame_cannon track sets pyroMode to 'active'
  const paletteDrop = buildCueFromPaletteItem(
    CUE_PALETTE_ITEMS[0],
    {
      key: 'unit:cannon-1',
      trackId: 'fx',
      blockId: 'cannon-1',
      blockType: 'flame_cannon',
      label: 'Flame Cannon #1',
      shortLabel: 'Cannon #1',
      accent: '#f97316',
      fxCategory: 'pyro',
    },
    2,
    128,
    30,
    false
  );
  assert.equal(paletteDrop.pieceFx?.pyroMode, 'active');
  assert.equal(paletteDrop.pieceFx?.laserPattern, undefined);
});


