import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  TARGET_FESTIVAL_CROWD_COUNT,
  generateArenaCrowdAndPitLayout,
} from './crowdBuilders';
import { createInstancedStageBatcher } from './instancedStageBatcher';
import { instantiateStageTemplate } from './stageTemplates';
import { SHARED_CROWD_ANIM_UNIFORMS } from './sharedMaterials';
import type { ConsoleState, VoxelBlock } from '../types/stage';

function makeMinimalConsoleState(overrides: Partial<ConsoleState> = {}): ConsoleState {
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
    masterDimmer: 1,
    manualTiltHeight: 0.5,
    beamSpread: 0.5,
    patternRotate: 0,
    movementSpeed: 0.5,
    hazeDensity: 0.5,
    bpm: 128,
    bloomStrength: 0.8,
    beamZoom: 1,
    ivlCurtainTilt: 0,
    ledBrightness: 1,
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
    cryoBurst: false,
    sparksBurst: false,
    flamesBurst: false,
    megaSmokeActive: false,
    fireworksSeq: 0,
    fakeoutHold: false,
    momentaryBlackoutHold: false,
    bassShakeEnabled: false,
    ledBrandBanner: false,
    beatSensitivity: 0.65,
    kickSyncEnabled: false,
    snareSyncEnabled: false,
    verticalTiltRange: 0.35,
    audioSyncOffsetMs: 0,
    laserOcclusion: true,
    ...overrides,
  };
}

test('festival stage generates 2,000+ diverse crowd members and 6-8 pit security guards', () => {
  const { blocks } = instantiateStageTemplate('mainstage_festival', 1);
  const layout = generateArenaCrowdAndPitLayout(blocks);

  assert.ok(
    layout.crowdPeople.length >= 2000 && layout.crowdPeople.length >= TARGET_FESTIVAL_CROWD_COUNT,
    `Expected >= ${TARGET_FESTIVAL_CROWD_COUNT} crowd instances, got ${layout.crowdPeople.length}`
  );
  assert.ok(
    layout.securityGuards.length >= 6 && layout.securityGuards.length <= 8,
    `Expected 6-8 security guards in pit, got ${layout.securityGuards.length}`
  );

  // Verify security guards stand inside pit (-Z behind Mojo barricade) facing crowd (+Z -> cos(yaw) < 0 in -Z local space)
  const frontBarriers = blocks.filter((b) => b.type === 'mojo_barrier' && Math.cos(b.rotY) > 0.5);
  assert.ok(frontBarriers.length > 0, 'Expected front Mojo barrier line');
  const barrierZ = frontBarriers[0].gz;
  for (const g of layout.securityGuards) {
    assert.ok(
      g.wz < barrierZ - 0.5 && g.wz > 0.8,
      `Expected security guard inside pit behind Mojo barricade (z=${barrierZ}), got wz=${g.wz}`
    );
    // Person anatomy faces -Z locally; worldYaw ~ Math.PI means forward is +Z toward crowd
    assert.ok(
      Math.cos(g.worldYaw) < -0.5,
      `Expected security guard facing crowd (+Z), got worldYaw=${g.worldYaw}`
    );
  }

  // Verify diverse male & female silhouettes, hoodies up, front-row rail leaners, phones, LED wristbands
  const males = layout.crowdPeople.filter((p) => p.gender === 'male');
  const females = layout.crowdPeople.filter((p) => p.gender === 'female');
  const hoodies = layout.crowdPeople.filter((p) => p.headwear === 'hoodie_up');
  const frontRow = layout.crowdPeople.filter((p) => p.isFrontRow);
  const leaners = layout.crowdPeople.filter((p) => p.poseMode === 'lean_rail');
  const phones = layout.crowdPeople.filter((p) => p.poseMode === 'phone');
  const wristbands = layout.crowdPeople.filter((p) => p.hasWristband);

  assert.ok(males.length > 500 && females.length > 500, 'Crowd mixes male & female figures');
  assert.ok(hoodies.length > 50, 'Crowd includes hoodie-up figures');
  assert.ok(frontRow.length >= 40, 'Front-row rail zone populated behind barricade');
  assert.ok(leaners.length > 10, 'Front row includes rail leaners');
  assert.ok(phones.length > 80, 'Crowd includes glowing smartphone recorders');
  assert.ok(wristbands.length > 200, 'Crowd includes reactive LED wristbands');

  // Ensure crowd members stay clear of the barrier & pit gap
  for (const p of layout.crowdPeople) {
    assert.ok(p.wz > 3.05, `Crowd person crossed barricade into pit: wz=${p.wz}`);
  }
});

test('clearing crowd removes audience while keeping security pit intact when barrier exists', () => {
  const barriersOnly: VoxelBlock[] = Array.from({ length: 12 }, (_, idx) => ({
    id: `bar-${idx}`,
    type: 'mojo_barrier',
    gx: idx - 6,
    gy: 0,
    gz: 2.5,
    rotY: 0,
  }));

  const layout = generateArenaCrowdAndPitLayout(barriersOnly);
  assert.equal(layout.crowdPeople.length, 0);
  assert.ok(layout.securityGuards.length >= 6 && layout.securityGuards.length <= 8);
});

test('instancedStageBatcher attaches GPU aPartInfo & aCrowdAnim attributes and animates O(1) via uniforms', () => {
  const scene = new THREE.Scene();
  const batcher = createInstancedStageBatcher(scene);
  const { blocks } = instantiateStageTemplate('mainstage_festival', 1);

  batcher.syncBlocks(blocks);

  const crowdGroup = scene.getObjectByName('instanced-crowd-system') as THREE.Group;
  const securityGroup = scene.getObjectByName('instanced-security-pit-system') as THREE.Group;
  assert.ok(crowdGroup && crowdGroup.children.length > 10);
  assert.ok(securityGroup && securityGroup.children.length >= 4);

  let totalInstancesOnShadowMesh = 0;
  for (const child of crowdGroup.children) {
    const im = child as THREE.InstancedMesh;
    assert.ok(im.geometry.getAttribute('aPartInfo'), 'Crowd mesh missing aPartInfo');
    assert.ok(im.geometry.getAttribute('aCrowdAnim'), 'Crowd mesh missing aCrowdAnim');
    if (im.count > totalInstancesOnShadowMesh) {
      totalInstancesOnShadowMesh = im.count;
    }
  }
  assert.ok(totalInstancesOnShadowMesh >= 2000);

  const primary = new THREE.Color(0x00f0ff);
  const secondary = new THREE.Color(0xff007f);
  batcher.updateCrowd(
    12.5,
    makeMinimalConsoleState({ manualBlinderHold: true, bpm: 150 }),
    primary,
    secondary,
    0.8,
    0.9
  );
  assert.equal(SHARED_CROWD_ANIM_UNIFORMS.uCrowdTime.value, 12.5);
  assert.ok(Math.abs(SHARED_CROWD_ANIM_UNIFORMS.uCrowdBpmScale.value - 150 / 128) < 1e-6);
  assert.ok(SHARED_CROWD_ANIM_UNIFORMS.uCrowdDropBoost.value > 0.5);

  batcher.dispose();
});
