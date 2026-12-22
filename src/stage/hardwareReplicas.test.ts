import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  attachHeatsinkFins,
  attachOpticalReflectorLens,
  attachPressureManifold,
  attachRearNeutrikPanel,
  attachRiggingClamps,
  attachTouringSideHandles,
  createBeveledChassisGeometry,
  createSculptedYokeArmGeometry,
  type DisposableItem,
} from './hardwareReplicas';
import { computeSolidWorldBox, createVoxelBlockInstance } from './fixtureBuilders';
import { generateCrowdSeeds } from './crowdBuilders';
import { createInstancedStageBatcher } from './instancedStageBatcher';
import {
  createAmpLa12xTexture,
  createBoneBumpTexture,
  createCdj3000ScreenTexture,
  createControlConsoleUiTexture,
  createCrowdContactShadowTexture,
  createCrowdFabricBumpTexture,
  createDiamondPlateTextureSet,
  createDistro220MeterTexture,
  createDjmA9ScreenTexture,
  createDmxOledTexture,
  createLedCabinetRearTextures,
  createProcessorP1Texture,
  createStageDeckBumpTexture,
  createStageDeckTexture,
  createStoneTextureSet,
  createWoodGrainTextureSet,
} from './stageTextures';
import type { AudioMetrics, BlockType, ConsoleState, CrowdBlockType, VoxelBlock } from '../types/stage';

function makeDummyTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

const dummyAudio: AudioMetrics = {
  bass: 0.72,
  mid: 0.48,
  high: 0.56,
  energy: 0.65,
  beatPulse: 0.82,
  kickPulse: 0.9,
  snarePulse: 0.35,
  kickLift: 0.42,
  snareDip: 0.18,
  kickHit: true,
  snareHit: false,
  snareSnapStep: 0,
};

function makeConsoleState(overrides: Partial<ConsoleState> = {}): ConsoleState {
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
    ledBrightness: 1.0,
    colorPalette: 'cyan',
    customColor: '#00f0ff',
    secondaryCustomColor: '#ff007f',
    dualColorSplit: false,
    rainbowSpeed: 0.5,
    laserColorPalette: 'cyber_cyan',
    laserDualSplit: false,
    lightColorPalette: 'ice_blue',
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
    cryoBurst: true,
    sparksBurst: true,
    flamesBurst: true,
    megaSmokeActive: false,
    fireworksSeq: 1,
    fakeoutHold: false,
    momentaryBlackoutHold: false,
    bassShakeEnabled: false,
    ledBrandBanner: false,
    laserOcclusion: true,
    floorPreset: 'wet_asphalt',
    skyMood: 'night',
    beatSensitivity: 0.5,
    kickSyncEnabled: true,
    snareSyncEnabled: true,
    verticalTiltRange: 0.5,
    audioSyncOffsetMs: 0,
    ...overrides,
  } as ConsoleState;
}

const HARDWARE_REPLICA_TYPES: BlockType[] = [
  'ma_grandma3',
  'pangolin_fb4',
  'resolume_arena',
  'dj_deck',
  'beam_mover',
  'wash_mover',
  'blinder',
  'robe_megapointe',
  'portman_p1_retro',
  'chauvet_color_strike_m',
  'gyro_orb_mover',
  'plasma_spark_wheel',
  'aurora_cryo_gantry',
  'madrix_pixel_ctrl',
  'kinetic_winch',
  'kinetic_truss_tri',
  'kvant_logolas',
  'tarm_20',
  'ivl_photon',
  'stage_block',
  'chain_hoist',
  'monitor_wedge',
  'led_wall',
  'led_dj_facade',
  'led_curved_wall',
  'led_ceiling_canopy',
  'audio_cdj_table_pro',
  'audio_synth_rig',
  'rig_distro_rack',
  'rig_concrete_ballast',
  'rig_chain_bag',
  'foh_booth',
  'cryo_jet',
  'co2_cryo_bazooka',
  'bubble_snow_machine',
  'flame_cannon',
  'low_fog_chiller',
  'fx_followspot_pro',
  'rig_spot_tower',
  'rig_camera_jib',
  'kvant_burstberry_8',
  'kvant_epic_270',
  'lw_beambar_12g',
  'ivl_dice',
  'ivl_carre',
  'ayrton_cobra_laser',
  'robe_pointe_laser',
  'laser_tri_prism_pod',
  'laser_arc_crown',
  'laser_matrix_wall_16',
  'pyro_mortar_rack',
  'pyro_mine_box',
];

test('hardwareReplicas procedural textures generate cleanly in headless Node', () => {
  const deckMap = createStageDeckTexture(4);
  const deckBump = createStageDeckBumpTexture(4);
  assert.ok(deckMap instanceof THREE.Texture && deckBump instanceof THREE.Texture);
  deckMap.dispose();
  deckBump.dispose();

  const roe = createLedCabinetRearTextures(4);
  assert.ok(roe.map instanceof THREE.Texture && roe.bumpMap instanceof THREE.Texture);
  roe.map.dispose();
  roe.bumpMap.dispose();

  const oled = createDmxOledTexture('400A • 3-PHASE');
  const cdj = createCdj3000ScreenTexture();
  const djm = createDjmA9ScreenTexture();
  const ma = createControlConsoleUiTexture('ma_grandma3');
  const chamsys = createControlConsoleUiTexture('chamsys_magicq');
  const resolume = createControlConsoleUiTexture('resolume_arena');
  const p1 = createProcessorP1Texture();
  const distro220 = createDistro220MeterTexture();
  const la12x = createAmpLa12xTexture();
  for (const tex of [oled, cdj, djm, ma, chamsys, resolume, p1, distro220, la12x]) {
    assert.ok(tex instanceof THREE.Texture);
    tex.dispose();
  }
});

test('hardwareReplicas shared chassis, yokes, clamps, Neutrik bays, optics, heatsinks, and manifolds build valid geometry', () => {
  const host = new THREE.Group();
  const disposables: DisposableItem[] = [];
  const chassisGeo = createBeveledChassisGeometry(0.8, 0.4, 0.5, 0.03);
  const yokeGeo = createSculptedYokeArmGeometry(0.45, 0.08, 0.07);
  assert.ok(chassisGeo.attributes.position.count > 24);
  assert.ok(yokeGeo.attributes.position.count > 12);
  chassisGeo.dispose();
  yokeGeo.dispose();

  attachRiggingClamps(host, [-0.18, 0.18], 0.4, 0, disposables, true);
  attachRearNeutrikPanel(host, 0.24, 0.2, -0.25, disposables);
  const lens = attachOpticalReflectorLens(host, 0.14, 0, 0.2, 0.25, Math.PI / 2, true, disposables);
  assert.ok(lens.dome instanceof THREE.Mesh && lens.reflector instanceof THREE.Mesh);
  attachHeatsinkFins(host, 0.5, 0.04, 0.2, 6, 0, 0.2, -0.22, false);
  attachTouringSideHandles(host, 0.4, 0.2, 0);
  attachPressureManifold(host, 0, 0.18, -0.15, disposables, -0.16);
  for (const d of disposables) d.dispose();
  assert.ok(host.children.length >= 6);
});

test('all Phase 1 & Phase 2 photorealistic fixtures build, keep finite localSolidBox, update in off/on/strobe states, hover, and dispose cleanly', () => {
  const glowTex = makeDummyTexture();
  const csOff = makeConsoleState({ masterPower: false, masterDimmer: 0, cryoBurst: false, flamesBurst: false });
  const csOn = makeConsoleState({ masterPower: true, masterDimmer: 1.0 });
  const csStrobe = makeConsoleState({
    masterPower: true,
    masterDimmer: 1.0,
    manualStrobeHold: true,
    manualBlinderHold: true,
    laserOverdriveHold: true,
    prismGobo: true,
    chopShutter: true,
  });
  const c1 = new THREE.Color('#00f0ff');
  const c2 = new THREE.Color('#ff007f');

  for (const modelType of HARDWARE_REPLICA_TYPES) {
    const block: VoxelBlock = {
      id: `replica-${modelType}`,
      type: modelType,
      gx: 2,
      gy: 1,
      gz: -3,
      rotY: 0.25,
    };

    const inst = createVoxelBlockInstance(block, glowTex);
    assert.ok(inst.root instanceof THREE.Group, `${modelType} root missing`);
    assert.ok(inst.hitBox, `${modelType} hitBox missing`);

    assert.ok(inst.boxW > 0 && inst.boxH > 0 && inst.boxD > 0, `${modelType} invalid box dims`);
    const box = computeSolidWorldBox(inst.root);
    assert.ok(!box.isEmpty(), `${modelType} missing non-empty solid bounds`);
    for (const v of [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z]) {
      assert.ok(Number.isFinite(v), `${modelType} solid bounds contain non-finite value`);
    }

    inst.update(0.1, 0.016, csOff, dummyAudio, c1, c2, 0, 1, null, false);
    inst.update(1.4, 0.016, csOn, dummyAudio, c1, c2, 0, 1, null, false);
    inst.update(2.2, 0.016, csStrobe, dummyAudio, c1, c2, 0, 1, null, false);

    inst.setEraserHover(true);
    inst.setEraserHover(false);
    inst.dispose();
  }

  glowTex.dispose();
});

test('procedural PBR texture sets for stone, bone, wood, diamond plate, and crowd weave generate cleanly in Node', () => {
  const stone = createStoneTextureSet(4);
  const bone = createBoneBumpTexture(4);
  const wood = createWoodGrainTextureSet(4);
  const diamond = createDiamondPlateTextureSet(4);
  const clothBump = createCrowdFabricBumpTexture(4);
  const contactShadow = createCrowdContactShadowTexture();

  for (const tex of [
    stone.map,
    stone.bumpMap,
    bone,
    wood.map,
    wood.bumpMap,
    diamond.map,
    diamond.bumpMap,
    clothBump,
    contactShadow,
  ]) {
    assert.ok(tex instanceof THREE.Texture);
    tex.dispose();
  }
});

test('crowd seeds and InstancedStageBatcher build realistic crowd anatomy, animate cleanly, and dispose without errors', () => {
  const variants: Array<{ type: CrowdBlockType; expectedMin: number }> = [
    { type: 'crowd_small', expectedMin: 7 },
    { type: 'crowd_row', expectedMin: 14 },
    { type: 'crowd_large', expectedMin: 30 },
  ];

  const blocks: VoxelBlock[] = [];
  for (let i = 0; i < variants.length; i++) {
    const { type, expectedMin } = variants[i];
    const block: VoxelBlock = {
      id: `crowd-test-${type}`,
      type,
      gx: i * 5 - 5,
      gy: 0,
      gz: 10,
      rotY: 0.15 * i,
    };
    blocks.push(block);

    const seeds = generateCrowdSeeds(type, block);
    assert.ok(seeds.length >= expectedMin, `${type} should generate >= ${expectedMin} people`);
    const headwearSet = new Set<string>();
    const poseSet = new Set<string>();
    for (const s of seeds) {
      assert.ok(Number.isFinite(s.x) && Number.isFinite(s.z) && Number.isFinite(s.scaleY));
      assert.ok(s.scaleY >= 0.85 && s.scaleY <= 1.15, `scaleY out of realistic human range: ${s.scaleY}`);
      headwearSet.add(s.headwear);
      poseSet.add(s.poseMode);
    }
    assert.ok(headwearSet.size >= 2, `${type} should include diverse headwear/hairstyles`);
    assert.ok(poseSet.size >= 2, `${type} should include diverse poses`);
  }

  blocks.push({
    id: 'barrier-test',
    type: 'mojo_barrier',
    gx: 0,
    gy: 0,
    gz: 7,
    rotY: 0,
  });

  const scene = new THREE.Scene();
  const batcher = createInstancedStageBatcher(scene);
  batcher.syncBlocks(blocks);
  batcher.setShadowsEnabled(true);
  assert.ok(scene.children.length > 0, 'instanced batcher should attach crowd & static meshes to scene');

  const csActive = makeConsoleState({
    masterPower: true,
    masterDimmer: 1,
    wristbandMode: 'wave',
  });
  const c1 = new THREE.Color('#00f0ff');
  const c2 = new THREE.Color('#ff007f');
  batcher.updateCrowd(0.25, csActive, c1, c2, dummyAudio.bass, dummyAudio.beatPulse);
  batcher.updateCrowd(1.75, makeConsoleState({ masterPower: false, wristbandMode: 'off' }), c1, c2, 0, 0);

  batcher.dispose();
  assert.equal(scene.children.length, 0, 'instanced batcher dispose should remove all meshes from scene');
});

