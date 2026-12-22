import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { ConsoleState, VoxelBlock } from '../types/stage';
import { resolvePieceFxConfig } from './fxResolver';
import {
  clampFloatingWindowPosition,
  getCenteredFloatingPosition,
} from './fxSetupHelpers';
import {
  MIN_CUE_DURATION_SEC,
  clampCueDurationSec,
  composeDurationFromMinSec,
  computeAutoExpandedShowDuration,
  createClipForStageTrack,
  evaluateTimecodeFrameAtTime,
  extractStageTimecodeTracks,
  formatCueDurationCompact,
  splitDurationToMinSec,
  splitTimelineCueAtPlayhead,
  type TimecodeShow,
} from '../utils/timecodeEngine';

function makeTestConsoleState(): ConsoleState {
  return {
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
    laserPattern: 'fan',
    movementPreset: 'sweep',
    masterDimmer: 1.0,
    manualTiltHeight: 0.5,
    beamSpread: 0.5,
    patternRotate: 0,
    movementSpeed: 0.5,
    hazeDensity: 0.5,
    bpm: 128,
    bloomStrength: 0.8,
    beamZoom: 1.0,
    ivlCurtainTilt: 0,
    ledBrightness: 1,
    colorPalette: 'cyan',
    customColor: '#00f0ff',
    secondaryCustomColor: '#ff007f',
    dualColorSplit: false,
    rainbowSpeed: 0.5,
    laserColorPalette: 'cyber_cyan',
    laserDualSplit: false,
    lightColorPalette: 'pure_white',
    ledColorPalette: 'original',
    logoLasText: 'CDBPRO',
    laserGroups: {},
    modelCalibrations: {},
    savedCues: [],
    activeCueId: null,
    moverPanOffset: 0,
    moverTiltOffset: 0,
    manualTiltHold: false,
    verticalSweep: false,
    horizontalPanScan: false,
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
    ledBrandBanner: false,
    beatSensitivity: 0.5,
    kickSyncEnabled: true,
    snareSyncEnabled: true,
    verticalTiltRange: 0.8,
    audioSyncOffsetMs: 0,
  };
}

describe('Per-piece FX resolver & stage-only Timecode auto-stop', () => {
  it('allows two identical laser fixtures side-by-side to run Laser Gun vs Flatwave independently', () => {
    const cs = makeTestConsoleState();
    const laserLeft: VoxelBlock = {
      id: 'laser-a',
      type: 'kvant_spectrum_30',
      gx: -3,
      gy: 2,
      gz: 0,
      rotY: 0,
      fxConfig: {
        enabled: true,
        laserPattern: 'single_beam',
        color: '#ff1428',
        chop: false,
      },
    };
    const laserRight: VoxelBlock = {
      id: 'laser-b',
      type: 'kvant_spectrum_30',
      gx: 3,
      gy: 2,
      gz: 0,
      rotY: 0,
      fxConfig: {
        enabled: true,
        laserPattern: 'sine_wave_sheet',
        color: '#00f0ff',
        chop: true,
        speedMul: 1.4,
      },
    };

    const resA = resolvePieceFxConfig(laserLeft, cs);
    const resB = resolvePieceFxConfig(laserRight, cs);

    assert.equal(resA.enabled, true);
    assert.equal(resA.laserPattern, 'single_beam');
    assert.equal(resA.color, '#ff1428');
    assert.equal(resA.chop, false);

    assert.equal(resB.enabled, true);
    assert.equal(resB.laserPattern, 'sine_wave_sheet');
    assert.equal(resB.color, '#00f0ff');
    assert.equal(resB.chop, true);
    assert.equal(resB.speedMul, 1.4);
  });

  it('extractStageTimecodeTracks lists only placed FX/stage gear numbered #1, #2 and skips generic unused tracks', () => {
    const blocks: VoxelBlock[] = [
      { id: 'tr1', type: 'truss_tri_span', gx: -4, gy: 0, gz: 0, rotY: 0 },
      { id: 'l1', type: 'kvant_spectrum_30', gx: -2, gy: 4, gz: 0, rotY: 0 },
      { id: 'l2', type: 'kvant_spectrum_30', gx: 2, gy: 4, gz: 0, rotY: 0 },
      { id: 'm1', type: 'beam_mover', gx: 0, gy: 4, gz: 0, rotY: 0 },
    ];

    const stageOnly = extractStageTimecodeTracks(blocks, false);
    assert.equal(stageOnly.length, 3);
    assert.equal(stageOnly[0].blockId, 'l1');
    assert.match(stageOnly[0].label, /#1$/);
    assert.equal(stageOnly[1].blockId, 'l2');
    assert.match(stageOnly[1].label, /#2$/);
    assert.equal(stageOnly[2].blockId, 'm1');
    assert.equal(stageOnly[2].fxCategory, 'light');
  });

  it('evaluateTimecodeFrameAtTime turns placed fixture ON inside its clip duration and auto-shuts OFF right after duration expires', () => {
    const cs = makeTestConsoleState();
    const blocks: VoxelBlock[] = [
      { id: 'l1', type: 'kvant_spectrum_30', gx: -2, gy: 4, gz: 0, rotY: 0 },
      { id: 'l2', type: 'kvant_spectrum_30', gx: 2, gy: 4, gz: 0, rotY: 0 },
    ];
    const tracks = extractStageTimecodeTracks(blocks, false);
    const clipL1 = createClipForStageTrack(tracks[0], 2.0, cs, false, 'en', {
      enabled: true,
      laserPattern: 'sine_wave_sheet',
      color: '#00f0ff',
    });
    clipL1.durationSec = 3.0; // active [2.0, 5.0)

    const clipL2 = createClipForStageTrack(tracks[1], 1.0, cs, false, 'en', {
      enabled: true,
      laserPattern: 'single_beam',
      color: '#ff1428',
    });
    clipL2.durationSec = 6.0; // active [1.0, 7.0)

    const show: TimecodeShow = {
      v: 1,
      name: 'Test Stage Show',
      bpm: 128,
      durationSec: 16,
      cues: [clipL1, clipL2],
    };

    // t = 0.5s: before both clips -> both OFF automatically
    const atStart = evaluateTimecodeFrameAtTime(show, 0.5, cs, blocks);
    assert.equal(atStart.blockFxOverrides.l1?.enabled, false);
    assert.equal(atStart.blockFxOverrides.l2?.enabled, false);

    // t = 3.5s: both active with completely independent patterns and colors
    const atMid = evaluateTimecodeFrameAtTime(show, 3.5, cs, blocks);
    assert.equal(atMid.blockFxOverrides.l1?.enabled, true);
    assert.equal(atMid.blockFxOverrides.l1?.laserPattern, 'sine_wave_sheet');
    assert.equal(atMid.blockFxOverrides.l1?.color, '#00f0ff');
    assert.equal(atMid.blockFxOverrides.l2?.enabled, true);
    assert.equal(atMid.blockFxOverrides.l2?.laserPattern, 'single_beam');
    assert.equal(atMid.blockFxOverrides.l2?.color, '#ff1428');

    // t = 5.05s: l1 auto-shutoff immediately after duration ended, l2 still running!
    const afterL1 = evaluateTimecodeFrameAtTime(show, 5.05, cs, blocks);
    assert.equal(afterL1.blockFxOverrides.l1?.enabled, false);
    assert.equal(afterL1.blockFxOverrides.l2?.enabled, true);
    assert.equal(afterL1.blockFxOverrides.l2?.laserPattern, 'single_beam');
  });

  it('supports micro 0.1s clip durations, minute/second duration conversions, and floating FX Rig centering/clamping', () => {
    const cs = makeTestConsoleState();
    const blocks: VoxelBlock[] = [
      { id: 'l1', type: 'kvant_spectrum_30', gx: -2, gy: 4, gz: 0, rotY: 0 },
    ];
    const tracks = extractStageTimecodeTracks(blocks, false);
    const clip = createClipForStageTrack(tracks[0], 1.0, cs, false, 'en');
    clip.durationSec = MIN_CUE_DURATION_SEC; // 0.1s

    const show: TimecodeShow = {
      v: 1,
      name: 'Micro & Multi-Minute',
      bpm: 128,
      durationSec: 32,
      cues: [clip],
    };

    assert.equal(evaluateTimecodeFrameAtTime(show, 1.05, cs, blocks).blockFxOverrides.l1?.enabled, true);
    assert.equal(evaluateTimecodeFrameAtTime(show, 1.12, cs, blocks).blockFxOverrides.l1?.enabled, false);

    // 0.2s clip can be split cleanly into 0.1s + 0.1s
    const splittable = { ...clip, durationSec: 0.2 };
    const split = splitTimelineCueAtPlayhead(splittable, 1.1);
    assert.ok(split !== null);
    assert.equal(split[0].durationSec, 0.1);
    assert.equal(split[1].durationSec, 0.1);

    // Minute + Second helpers
    assert.equal(clampCueDurationSec(0.01), 0.1);
    assert.equal(composeDurationFromMinSec(2, 15.5), 135.5);
    assert.deepEqual(splitDurationToMinSec(135.5), { minutes: 2, seconds: 15.5 });
    assert.equal(formatCueDurationCompact(0.1), '0.1s');
    assert.equal(formatCueDurationCompact(135.5), '2m 15.5s');
    assert.equal(computeAutoExpandedShowDuration(32, 10, 120), 130);

    // Floating FX Setup position clamping & centering
    const centered = getCenteredFloatingPosition({
      width: 460,
      height: 300,
      viewportWidth: 1440,
      viewportHeight: 900,
      verticalBias: 'center',
    });
    assert.deepEqual(centered, { x: 490, y: 300 });
    const clamped = clampFloatingWindowPosition({
      x: -50,
      y: 9999,
      width: 460,
      height: 300,
      viewportWidth: 1440,
      viewportHeight: 900,
      margin: 8,
    });
    assert.deepEqual(clamped, { x: 8, y: 592 });
  });
});
