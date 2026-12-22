import test from 'node:test';
import assert from 'node:assert/strict';
import type { ConsoleState, VoxelBlock } from '../types/stage';
import { DEFAULT_ARTNET_CONFIG } from './showControlProtocols';
import {
  buildDmxUniverseFrames,
  isValidWebSocketUrl,
  serializeDmxBridgeEnvelope,
} from './dmxBridge';

function makeConsole(overrides?: Partial<ConsoleState>): ConsoleState {
  return {
    masterPower: true,
    masterDimmer: 1.0,
    manualTiltHeight: 0.5,
    beamSpread: 0.5,
    patternRotate: 0,
    movementSpeed: 0.5,
    hazeDensity: 0.4,
    bloomStrength: 0.45,
    beamZoom: 1,
    ivlCurtainTilt: 0.15,
    moverPanOffset: 0,
    moverTiltOffset: 0,
    manualTiltHold: false,
    verticalSweep: false,
    horizontalPanScan: true,
    beamTwist: false,
    prismGobo: false,
    chopShutter: false,
    manualStrobeHold: false,
    laserPattern: 'fan',
    colorPalette: 'cyan',
    laserColorPalette: 'crimson_red',
    lightColorPalette: 'pure_white',
    customColor: '#00f0ff',
    secondaryCustomColor: '#ff1ead',
    dualColorSplit: false,
    logoLasText: 'CDBPRO',
    activeGroups: {
      allLasers: true,
      ivlCurtains: true,
      skyLasers: true,
      beamBars: true,
      movingHeads: true,
      ledWall: true,
    },
    dmxGroups: { A: true, B: true, C: true, D: true },
    savedCues: [],
    activeCueId: null,
    ...overrides,
  } as ConsoleState;
}

function makeBlock(id: string, type: VoxelBlock['type'], gx = 0): VoxelBlock {
  return {
    id,
    type,
    gx,
    gy: 4,
    gz: 0,
    rotX: 0,
    rotY: 0,
    rotZ: 0,
  };
}

test('buildDmxUniverseFrames encodes dimmer, RGB, pan/tilt, strobe to patched DMX channels', () => {
  const cs = makeConsole({
    masterPower: true,
    masterDimmer: 1.0,
    moverPanOffset: 0,
    moverTiltOffset: 1,
    manualStrobeHold: true,
    laserColorPalette: 'crimson_red',
  });

  const blocks = [makeBlock('b1', 'beam_mover', -2), makeBlock('l1', 'ayrton_cobra_laser', 2)];
  const result = buildDmxUniverseFrames(blocks, cs);

  assert.equal(result.universeCount >= 1, true);
  assert.equal(result.rows.length, 2);

  const u1 = result.universes.get(1);
  assert.ok(u1);
  const firstRow = result.rows[0];
  const base = firstRow.channel - 1;
  assert.ok(u1[base] >= 200); // dimmer high
  assert.equal(u1[base + 1], 245); // strobe active
  assert.equal(u1[base + 5], 128); // pan center
  assert.equal(u1[base + 6], 255); // tilt max
});

test('buildDmxUniverseFrames zeroes dimmer on blackout', () => {
  const cs = makeConsole({ masterPower: false, masterDimmer: 1.0 });
  const blocks = [makeBlock('b1', 'beam_mover', 0)];
  const result = buildDmxUniverseFrames(blocks, cs);
  assert.equal(result.rows[0].dimmer, 0);
  assert.equal(result.rows[0].strobe, 0);
});

test('serializeDmxBridgeEnvelope produces valid Art-Net JSON and binary packet', () => {
  const slots = new Uint8Array(512);
  slots[0] = 255;
  slots[2] = 128;
  const { json, artNetPacket } = serializeDmxBridgeEnvelope({
    universe: 1,
    artNet: DEFAULT_ARTNET_CONFIG,
    dmxSlots: slots,
    sequence: 7,
  });
  const parsed = JSON.parse(json) as { type: string; universe: number; sequence: number; channels: number[] };
  assert.equal(parsed.type, 'artnet_dmx');
  assert.equal(parsed.universe, 1);
  assert.equal(parsed.sequence, 7);
  assert.equal(parsed.channels[0], 255);
  assert.equal(artNetPacket[0], 0x41); // 'A'
  assert.equal(artNetPacket[12], 7); // sequence
});

test('isValidWebSocketUrl validates ws:// and wss:// endpoints', () => {
  assert.equal(isValidWebSocketUrl('ws://localhost:8080'), true);
  assert.equal(isValidWebSocketUrl('wss://bridge.example.com/dmx'), true);
  assert.equal(isValidWebSocketUrl('http://localhost:8080'), false);
  assert.equal(isValidWebSocketUrl(''), false);
});
