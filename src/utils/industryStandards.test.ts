import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCueSheetCsv,
  buildGdtfFixtureTypeXml,
  buildMvrSceneDescriptionXml,
  parseDmxPatchCsvToBlocks,
  parseMvrXmlToBlocks,
} from './mvrInterop';
import { buildStagePlotReport } from './stagePlotReport';
import {
  DEFAULT_FOCUS_POINTS,
  aimBlockAtFocusPoint,
  clampPanTiltDeg,
  computeAimTowardFocusPoint,
} from './focusPoints';
import {
  DEFAULT_PHASER_CONFIG,
  bakePhaserToTimelineCues,
  computePhaserSample,
} from '../stage/phaserEngine';
import {
  DEFAULT_ARTNET_CONFIG,
  buildArtDmxPacket,
  computeArtNetPortAddress,
  encodeMtcQuarterFrames,
  getSacnMulticastIp,
} from './showControlProtocols';
import type { ConsoleState, VoxelBlock } from '../types/stage';
import {
  evaluateTimecodeFrameAtTime,
  type StageTimecodeTrack,
  type TimecodeShow,
} from './timecodeEngine';

const SAMPLE_BLOCKS: VoxelBlock[] = [
  { id: 'lsr_1', type: 'kvant_spectrum', gx: -4, gy: 4, gz: -6, rotY: 0 },
  { id: 'lsr_2', type: 'kvant_spectrum', gx: 4, gy: 4, gz: -6, rotY: 0 },
  { id: 'bld_1', type: 'blinder', gx: 0, gy: 5, gz: -5, rotY: 0 },
];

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

test('MVR XML export and import preserve fixtures, coordinates, and DMX addresses', () => {
  const report = buildStagePlotReport({
    blocks: SAMPLE_BLOCKS,
    projectName: 'Festival Test',
    djName: 'DJ CDB',
  });
  const xml = buildMvrSceneDescriptionXml(report, SAMPLE_BLOCKS, DEFAULT_FOCUS_POINTS.slice(0, 2));
  assert.ok(xml.includes('<GeneralSceneDescription'));
  assert.ok(xml.includes('GDTFSpec'));
  assert.ok(xml.includes('<FocusPoints>'));

  const parsed = parseMvrXmlToBlocks(xml);
  assert.equal(parsed.importedCount, 3);
  assert.equal(parsed.blocks[0].type, 'kvant_spectrum');
  assert.equal(parsed.blocks[0].gx, -4);
  assert.equal(parsed.blocks[0].gz, -6);
  assert.ok(parsed.blocks[0].calibration?.dmxUniverse);
});

test('GDTF FixtureType XML includes DMX channels and pan/tilt limits', () => {
  const gdtf = buildGdtfFixtureTypeXml({
    type: 'beam_mover',
    label: 'Pro Beam 350',
    dmxFootprint: 16,
  });
  assert.ok(gdtf.includes('<GDTF DataVersion="1.2">'));
  assert.ok(gdtf.includes('Attribute="Pan"'));
  assert.ok(gdtf.includes('Attribute="Iris"'));
  assert.ok(gdtf.includes('-270..270'));
});

test('CSV patch import parses fixtures and Cue Sheet CSV exports fade-in/fade-out columns', () => {
  const csv = [
    'Name,Type,Universe,Address,Pos X,Pos Y,Pos Z',
    'Laser Left,kvant_spectrum,1,1,-3.5,4.2,-5',
    'Front Blinder,blinder,1,33,0,5.5,-4',
  ].join('\n');
  const imported = parseDmxPatchCsvToBlocks(csv);
  assert.equal(imported.importedCount, 2);
  assert.equal(imported.blocks[0].calibration?.dmxUniverse, 1);
  assert.equal(imported.blocks[0].calibration?.dmxChannel, 1);
  assert.equal(imported.blocks[1].type, 'blinder');
  assert.equal(imported.blocks[1].gx, 0);

  const show: TimecodeShow = {
    v: 1,
    name: 'Test Show',
    bpm: 128,
    durationSec: 32,
    cues: [
      {
        id: 'c1',
        timeSec: 2,
        durationSec: 4,
        fadeSec: 0.5,
        fadeOutSec: 1.0,
        track: 'lasers',
        action: 'laser_pattern',
        label: 'Opening Fan',
        color: '#22d3ee',
        pieceFx: { laserPattern: 'fan' },
      },
    ],
  };
  const sheet = buildCueSheetCsv(show);
  assert.ok(sheet.includes('Fade Out (s)'));
  assert.ok(sheet.includes('Opening Fan'));
  assert.ok(sheet.includes('1.00'));
});

test('Focus Points aiming computes accurate angles and clamps pan/tilt limits', () => {
  const centerTarget = { x: 0, y: 1.8, z: 0 };
  const aimLeft = computeAimTowardFocusPoint({ x: -4, y: 4, z: -4 }, centerTarget);
  assert.ok(aimLeft.yawDeg > 0);
  assert.ok(aimLeft.pitchDeg < 0);
  assert.ok(aimLeft.distanceM > 5);

  const clamped = clampPanTiltDeg(400, -200);
  assert.equal(clamped.panDeg, 270);
  assert.equal(clamped.tiltDeg, -135);

  const aimed = aimBlockAtFocusPoint(SAMPLE_BLOCKS[0], DEFAULT_FOCUS_POINTS[0]);
  assert.ok(typeof aimed.calibration?.panOffset === 'number');
  assert.ok(typeof aimed.calibration?.tiltOffset === 'number');
  assert.ok(aimed.calibration!.panOffset >= -1 && aimed.calibration!.panOffset <= 1);
  assert.ok(aimed.calibration!.tiltOffset >= -1 && aimed.calibration!.tiltOffset <= 1);
});

test('Timecode Fade-In and Fade-Out envelopes attenuate fixture intensityMul accurately', () => {
  const show: TimecodeShow = {
    v: 1,
    name: 'Envelope Test',
    bpm: 120,
    durationSec: 10,
    cues: [
      {
        id: 'env_1',
        timeSec: 1,
        durationSec: 4,
        fadeSec: 1,
        fadeOutSec: 1,
        track: 'lasers',
        targetBlockId: 'lsr_1',
        action: 'laser_pattern',
        label: 'Env Beam',
        color: '#22d3ee',
        pieceFx: { enabled: true, intensityMul: 1, laserPattern: 'fan' },
      },
    ],
  };
  const baseConsole = makeTestConsoleState();
  const midFadeIn = evaluateTimecodeFrameAtTime(show, 1.5, baseConsole, SAMPLE_BLOCKS);
  const peak = evaluateTimecodeFrameAtTime(show, 3.0, baseConsole, SAMPLE_BLOCKS);
  const midFadeOut = evaluateTimecodeFrameAtTime(show, 4.5, baseConsole, SAMPLE_BLOCKS);
  assert.equal(midFadeIn.blockFxOverrides['lsr_1']?.intensityMul, 0.5);
  assert.equal(peak.blockFxOverrides['lsr_1']?.intensityMul, 1);
  assert.equal(midFadeOut.blockFxOverrides['lsr_1']?.intensityMul, 0.5);
});

test('grandMA3 Phaser generator produces valid samples and bakes staggered cues', () => {
  for (const shape of ['wave', 'chase', 'circle', 'figure8', 'rainbow', 'symmetrical_fan'] as const) {
    const sample = computePhaserSample({ ...DEFAULT_PHASER_CONFIG, shape }, 0, 4, 1.25, 128);
    assert.ok(sample.dimmer >= 0 && sample.dimmer <= 1);
    assert.ok(sample.panOffset >= -1 && sample.panOffset <= 1);
    assert.ok(sample.tiltOffset >= -1 && sample.tiltOffset <= 1);
    assert.match(sample.colorHex, /^#[0-9a-f]{6}$/i);
  }

  const tracks: StageTimecodeTrack[] = [
    { key: 'b:lsr_1', trackId: 'lasers', blockId: 'lsr_1', label: 'Laser #1', shortLabel: 'L1', accent: '#22d3ee', fxCategory: 'laser' },
    { key: 'b:lsr_2', trackId: 'lasers', blockId: 'lsr_2', label: 'Laser #2', shortLabel: 'L2', accent: '#22d3ee', fxCategory: 'laser' },
  ];
  const cues = bakePhaserToTimelineCues({ ...DEFAULT_PHASER_CONFIG, shape: 'figure8' }, tracks, 4, 128);
  assert.equal(cues.length, 2);
  assert.ok(cues[0].targetBlockId === 'lsr_1');
  assert.ok(cues[0].fadeOutSec !== undefined);
});

test('Art-Net 4 packet, sACN multicast IP, and MTC Quarter-Frame encoder match specs', () => {
  assert.equal(computeArtNetPortAddress(1, 2, 3), (1 << 8) | (2 << 4) | 3);
  const pkt = buildArtDmxPacket({ ...DEFAULT_ARTNET_CONFIG, net: 0, subNet: 0, universe: 2 }, new Uint8Array([255, 128, 64, 0]), 7);
  assert.equal(pkt.length, 22);
  assert.equal(String.fromCharCode(...pkt.slice(0, 7)), 'Art-Net');
  assert.equal(pkt[8], 0x00);
  assert.equal(pkt[9], 0x50); // OpDmx little-endian
  assert.equal(pkt[12], 7); // sequence
  assert.equal(pkt[14], 2); // universe 2
  assert.equal(pkt[18], 255);

  assert.equal(getSacnMulticastIp(1), '239.255.0.1');
  assert.equal(getSacnMulticastIp(257), '239.255.1.1');

  const qf = encodeMtcQuarterFrames(65.5, 30);
  assert.equal(qf.length, 8);
  assert.ok(qf.every((pair) => pair[0] === 0xf1));
});
