import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ConsoleState, VoxelBlock } from '../types/stage';
import {
  batchPatchTimelineCues,
  createBatchClipsForTracks,
  duplicateOrPasteTimelineCues,
  evaluateTimecodeFrameAtTime,
  extractStageTimecodeTracks,
  filterCueIdsByScope,
  generateChaseStaggerStarts,
  type TimecodeShow,
} from '../utils/timecodeEngine';

function makeConsole(): ConsoleState {
  return {
    masterPower: false,
    activeGroups: {
      allLasers: true,
      ivlCurtains: true,
      skyLasers: true,
      beamBars: true,
      movingHeads: true,
      ledWall: true,
    },
    dmxGroups: { A: true, B: true, C: true, D: true },
    laserPattern: 'fan',
    movementPreset: 'sweep',
    masterDimmer: 0.9,
    manualTiltHeight: 0.5,
    beamSpread: 0.5,
    patternRotate: 0,
    movementSpeed: 0.5,
    hazeDensity: 0.4,
    bpm: 128,
    bloomStrength: 0.5,
    beamZoom: 1,
    ivlCurtainTilt: 0.1,
    ledBrightness: 1,
    colorPalette: 'cyan',
    customColor: '#00f0ff',
    secondaryCustomColor: '#ff1ead',
    dualColorSplit: false,
    rainbowSpeed: 1,
    laserColorPalette: 'cyber_cyan',
    laserDualSplit: false,
    lightColorPalette: 'pure_white',
    ledColorPalette: 'original',
    logoLasText: 'TEST',
    laserGroups: {},
    modelCalibrations: {},
    savedCues: [],
    activeCueId: null,
    moverPanOffset: 0,
    moverTiltOffset: 0,
    manualTiltHold: false,
    verticalSweep: false,
    horizontalPanScan: true,
    beamTwist: false,
    prismGobo: false,
    chopShutter: false,
    cinemaOrbit: false,
    laserOverdriveHold: false,
    manualBlinderHold: false,
    manualStrobeHold: false,
    cryoBurst: false,
    sparksBurst: false,
    flamesBurst: false,
    megaSmokeActive: false,
    fakeoutHold: false,
    momentaryBlackoutHold: false,
    bassShakeEnabled: false,
    ledBrandBanner: true,
    beatSensitivity: 0.6,
    kickSyncEnabled: true,
    snareSyncEnabled: true,
    verticalTiltRange: 0.5,
    audioSyncOffsetMs: 0,
  };
}

describe('Timecode Multi-Select, Batch Edit & Chase Stagger Engine', () => {
  const blocks: VoxelBlock[] = [
    { id: 'las-1', type: 'kvant_spectrum', gx: -4, gy: 3, gz: 0, rotY: 0 },
    { id: 'las-2', type: 'kvant_spectrum', gx: 0, gy: 3, gz: 0, rotY: 0 },
    { id: 'las-3', type: 'kvant_spectrum', gx: 4, gy: 3, gz: 0, rotY: 0 },
    { id: 'bl-1', type: 'blinder', gx: -3, gy: 4, gz: 1, rotY: 0 },
    { id: 'bl-2', type: 'blinder', gx: 3, gy: 4, gz: 1, rotY: 0 },
  ];

  const baseShow: TimecodeShow = {
    v: 1,
    name: 'Batch Test Show',
    bpm: 120,
    durationSec: 16,
    cues: [],
  };

  it('batch-creates clips for all lasers and all blinders, filters by scope, and edits all selected simultaneously', () => {
    const cs = makeConsole();
    const stageTracks = extractStageTimecodeTracks(blocks, true);
    const laserTracks = stageTracks.filter((t) => t.fxCategory === 'laser');
    const lightTracks = stageTracks.filter((t) => t.fxCategory === 'light');

    const res1 = createBatchClipsForTracks(baseShow, laserTracks, 2.0, 4.0, cs, false, 'en');
    assert.equal(res1.createdIds.length, 3);

    const res2 = createBatchClipsForTracks(res1.show, lightTracks, 2.0, 4.0, cs, false, 'en');
    assert.equal(res2.createdIds.length, 2);
    assert.equal(res2.show.cues.length, 5);

    const selectedLaserIds = filterCueIdsByScope(res2.show, stageTracks, 'lasers');
    const selectedLightIds = filterCueIdsByScope(res2.show, stageTracks, 'lights');
    const selectedAllIds = filterCueIdsByScope(res2.show, stageTracks, 'all');

    assert.equal(selectedLaserIds.length, 3);
    assert.equal(selectedLightIds.length, 2);
    assert.equal(selectedAllIds.length, 5);

    // Edit ALL 3 lasers simultaneously to tunnel + crimson red + chop ON
    const afterLaserBatch = batchPatchTimelineCues(res2.show, selectedLaserIds, (cue) => ({
      ...cue,
      color: '#ff1e42',
      pieceFx: {
        ...(cue.pieceFx ?? {}),
        enabled: true,
        laserPattern: 'tunnel',
        color: '#ff1e42',
        chop: true,
      },
    }));

    // Edit ALL 2 blinders simultaneously to blinder mode + gold color
    const afterLightBatch = batchPatchTimelineCues(afterLaserBatch, selectedLightIds, (cue) => ({
      ...cue,
      color: '#fbbf24',
      pieceFx: {
        ...(cue.pieceFx ?? {}),
        enabled: true,
        lightMode: 'blinder',
        color: '#fbbf24',
        intensityMul: 1.5,
      },
    }));

    // Live timeline evaluation at t=3.0s should activate every batch-edited fixture
    const frame = evaluateTimecodeFrameAtTime(afterLightBatch, 3.0, cs, blocks);
    assert.equal(frame.blockFxOverrides['las-1']?.laserPattern, 'tunnel');
    assert.equal(frame.blockFxOverrides['las-2']?.laserPattern, 'tunnel');
    assert.equal(frame.blockFxOverrides['las-3']?.chop, true);
    assert.equal(frame.blockFxOverrides['bl-1']?.lightMode, 'blinder');
    assert.equal(frame.blockFxOverrides['bl-2']?.intensityMul, 1.5);
  });

  it('staggers selected clips sequentially for chase effects and duplicates cleanly', () => {
    const cs = makeConsole();
    const stageTracks = extractStageTimecodeTracks(blocks, true);
    const laserTracks = stageTracks.filter((t) => t.fxCategory === 'laser');
    const { show: s1, createdIds } = createBatchClipsForTracks(baseShow, laserTracks, 1.0, 2.0, cs, false);

    const staggered = generateChaseStaggerStarts(s1, createdIds, 4.0, 0.25, false, stageTracks);
    const starts = staggered.cues.map((c) => c.timeSec);
    assert.deepEqual(starts, [4.0, 4.25, 4.5]);

    const dup = duplicateOrPasteTimelineCues(staggered, staggered.cues, 8.0);
    assert.equal(dup.createdIds.length, 3);
    assert.equal(dup.show.cues.length, 6);
    const pastedStarts = dup.show.cues.slice(3).map((c) => c.timeSec);
    assert.deepEqual(pastedStarts, [8.0, 8.25, 8.5]);
  });

  it('respects locked tracks during batch edits', () => {
    const cs = makeConsole();
    const stageTracks = extractStageTimecodeTracks(blocks, true);
    const { show: s1, createdIds } = createBatchClipsForTracks(baseShow, stageTracks.filter((t) => Boolean(t.blockId)), 1.0, 3.0, cs, false);
    const lockedShow: TimecodeShow = {
      ...s1,
      lockedTracks: ['lighting'],
    };

    const updated = batchPatchTimelineCues(lockedShow, createdIds, (cue) => ({
      ...cue,
      timeSec: 5.0,
    }));

    const lightCueAfter = updated.cues.find((c) => c.track === 'lighting');
    const laserCueAfter = updated.cues.find((c) => c.track === 'lasers');
    assert.equal(lightCueAfter?.timeSec, 1.0, 'Locked lighting track should remain untouched');
    assert.equal(laserCueAfter?.timeSec, 5.0, 'Unlocked lasers track should update');
  });
});
