import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  STUDIO_DAYLIGHT_BG_HEX,
  resolveSceneLightingConfig,
} from './studioEnvironment.ts';
import { solveMagneticSnap } from './magneticSnap.ts';
import {
  buildMergedOutlineGeometry,
  createInstancedCadOutlineBatch,
} from './cadOutlines.ts';
import {
  createLedWallShaderMaterial,
  createVoxelBlockInstance,
} from './fixtureBuilders.ts';
import {
  SHARED_DICHROIC_GLASS_MAT,
  SHARED_LASER_HAZARD_MAT,
  SHARED_OPTICAL_GLASS_MAT,
} from './sharedMaterials.ts';
import {
  buildStageEnvironment,
  resolveFloorSurfaceProperties,
} from './stageEnvironment.ts';
import { getOrBuildBatchedTemplate } from './mergedTemplates.ts';
import { buildBonusProModelInstance } from './proBonusExpansion.ts';
import {
  ARENA_FLOOR_PRESETS,
  getArenaFloorPreset,
  type LedWallConfig,
  type StageBlockConfig,
  type VoxelBlock,
} from '../types/stage.ts';

const TEST_STAGE_CFG: StageBlockConfig = {
  shape: 'cube',
  scaleW: 4,
  scaleH: 1,
};

const TEST_LED_CFG: LedWallConfig = {
  width: 4,
  height: 2,
  useMedia: false,
  mappingMode: 'unified',
};

test('resolveSceneLightingConfig enables bright daylight CAD studio strictly in Builder mode', () => {
  const builderCfg = resolveSceneLightingConfig({
    mode: 'builder',
    displayPureMode: false,
    masterPower: false,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'arena_marley',
    skyMood: 'night',
  });
  assert.equal(builderCfg.lightingMode, 'studio_daylight');
  assert.equal(builderCfg.isDaylightStudio, true);
  assert.equal(builderCfg.bgHex, STUDIO_DAYLIGHT_BG_HEX);
  assert.ok(builderCfg.hemiIntensity >= 0.6 && builderCfg.hemiIntensity <= 0.9);
  assert.ok(builderCfg.keyIntensity <= 0.4);
  assert.ok(builderCfg.shadowKeyIntensity >= 0.7 && builderCfg.shadowKeyIntensity <= 1.0);
  assert.equal(builderCfg.allowStudioShadows, true);

  const builderPowered = resolveSceneLightingConfig({
    mode: 'builder',
    displayPureMode: false,
    masterPower: true,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'arena_marley',
    skyMood: 'night',
  });
  assert.equal(builderPowered.isDaylightStudio, true);

  const workLightLiveCfg = resolveSceneLightingConfig({
    mode: 'console',
    displayPureMode: false,
    masterPower: false,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'arena_marley',
    skyMood: 'night',
  });
  assert.equal(workLightLiveCfg.lightingMode, 'live_night');
  assert.equal(workLightLiveCfg.isWorkLightActive, true);
  assert.equal(workLightLiveCfg.isDaylightStudio, false);
  assert.notEqual(workLightLiveCfg.bgHex, STUDIO_DAYLIGHT_BG_HEX);

  const liveCfg = resolveSceneLightingConfig({
    mode: 'console',
    displayPureMode: false,
    masterPower: true,
    workLightEnabled: false,
    hazeDensity: 0.45,
    floorPreset: 'arena_marley',
    skyMood: 'night',
  });
  assert.equal(liveCfg.lightingMode, 'live_night');
  assert.equal(liveCfg.isDaylightStudio, false);
  assert.equal(liveCfg.bgHex, 0x030305);
});

test('solveMagneticSnap connects stage decks, stairs, guardrails, trusses, and LED walls edge-to-edge without gaps', () => {
  const existingDeck: VoxelBlock = {
    id: 'deck-1',
    type: 'stage_block',
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
    shape: 'cube',
    scaleW: 4,
    scaleH: 1,
  };

  // 1. Adjacent 4m stage deck snaps flush at gx = +4, gy = 0, gz = 0
  const deckSnap = solveMagneticSnap({
    selectedType: 'stage_block',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [2.1, 0.5, 0],
    hitBlockId: 'deck-1',
    hitNormal: [1, 0, 0],
    existingBlocks: [existingDeck],
  });
  assert.ok(deckSnap);
  assert.equal(deckSnap.snapKind, 'stage_deck');
  assert.ok(Math.abs(deckSnap.x - 4) < 0.01);
  assert.ok(Math.abs(deckSnap.y - 0) < 0.01);
  assert.ok(Math.abs(deckSnap.z - 0) < 0.01);

  // 2. Side access stairs dock flush against deck edge at z = +0.5 + 0.975 = +1.475
  const stairSnap = solveMagneticSnap({
    selectedType: 'stage_stairs_pro',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [0, 1.0, 0.6],
    hitBlockId: 'deck-1',
    existingBlocks: [existingDeck],
  });
  assert.ok(stairSnap);
  assert.equal(stairSnap.snapKind, 'stage_stair');
  assert.ok(Math.abs(stairSnap.x - 0) < 0.02);
  assert.ok(Math.abs(stairSnap.y - 0) < 0.02);
  assert.ok(Math.abs(stairSnap.z - 1.475) < 0.02);

  // 3. Safety guardrail snaps cleanly onto stage top back edge (y = 1.0, z = -0.42)
  const railSnap = solveMagneticSnap({
    selectedType: 'stage_guardrail_bar',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [0, 1.0, -0.5],
    hitBlockId: 'deck-1',
    existingBlocks: [existingDeck],
  });
  assert.ok(railSnap);
  assert.equal(railSnap.snapKind, 'stage_rail');
  assert.ok(Math.abs(railSnap.y - 1.0) < 0.02);
  assert.ok(Math.abs(railSnap.z - -0.42) < 0.02);

  // 4. LED Wall 4x2 snaps flush horizontally next to existing LED Wall at gx = +4
  const existingLed: VoxelBlock = {
    id: 'led-1',
    type: 'led_wall',
    gx: 0,
    gy: 1,
    gz: -2,
    rotY: 0,
    ledW: 4,
    ledH: 2,
  };
  const ledSnap = solveMagneticSnap({
    selectedType: 'led_wall',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [2.1, 2.0, -2],
    hitBlockId: 'led-1',
    hitNormal: [1, 0, 0],
    existingBlocks: [existingLed],
  });
  assert.ok(ledSnap);
  assert.equal(ledSnap.snapKind, 'led');
  assert.ok(Math.abs(ledSnap.x - 4) < 0.02);
  assert.ok(Math.abs(ledSnap.y - 1) < 0.02);
  assert.ok(Math.abs(ledSnap.z - -2) < 0.02);

  // 5. Horizontal truss snaps end-to-end with zero gap
  const existingTruss: VoxelBlock = {
    id: 'truss-1',
    type: 'truss_horizontal',
    gx: 0,
    gy: 4,
    gz: 0,
    rotY: 0,
    trussLen: 2,
  };
  const trussSnap = solveMagneticSnap({
    selectedType: 'truss_horizontal',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 2,
    rotY: 0,
    cursorPt: [1.1, 4.5, 0],
    hitBlockId: 'truss-1',
    hitNormal: [1, 0, 0],
    existingBlocks: [existingTruss],
  });
  assert.ok(trussSnap);
  assert.equal(trussSnap.snapKind, 'truss');
  assert.ok(Math.abs(trussSnap.x - 2) < 0.02);
  assert.ok(Math.abs(trussSnap.y - 4) < 0.02);
});

import { STAGE_TEMPLATES, instantiateStageTemplate } from './stageTemplates.ts';

test('all 4 studio festival templates (Mega-Rig, Boiler Room 360, Laser Tunnel, Outdoor Roof) include architectural gear and valid bounds', () => {
  const ids = [
    'festival_mega_rig',
    'boiler_room_cage',
    'techno_laser_tunnel',
    'outdoor_concert_roof',
  ] as const;

  for (const id of ids) {
    const meta = STAGE_TEMPLATES.find((t) => t.id === id);
    assert.ok(meta, `Missing template metadata for ${id}`);
    const inst = instantiateStageTemplate(id);
    assert.ok(inst.blocks.length >= 55, `${id} should have >= 55 blocks, got ${inst.blocks.length}`);

    const types = new Set(inst.blocks.map((b) => b.type));
    assert.ok(types.has('stage_block'), `${id} missing stage_block`);
    assert.ok(types.has('dj_deck'), `${id} missing dj_deck`);
    assert.ok(types.has('stage_stairs_pro'), `${id} missing stage_stairs_pro`);
    assert.ok(types.has('stage_guardrail_bar'), `${id} missing stage_guardrail_bar`);
    assert.ok(types.has('subwoofer'), `${id} missing subwoofer`);
    assert.ok(types.has('beam_mover'), `${id} missing beam_mover`);

    for (const blk of inst.blocks) {
      assert.ok(blk.gy >= 0, `${id}:${blk.type} has negative gy=${blk.gy}`);
      assert.ok(Math.abs(blk.gx) <= 30 && Math.abs(blk.gz) <= 30, `${id}:${blk.type} out of bounds`);
    }
  }

  const roofBlocks = instantiateStageTemplate('outdoor_concert_roof').blocks;
  const roofTypes = new Set(roofBlocks.map((b) => b.type));
  assert.ok(roofTypes.has('stage_roof'), 'outdoor_concert_roof missing stage_roof');
  assert.ok(roofTypes.has('stage_side_scrim'), 'outdoor_concert_roof missing stage_side_scrim');
  assert.ok(roofTypes.has('line_array'), 'outdoor_concert_roof missing line_array');
  assert.ok(roofTypes.has('led_curved_wall'), 'outdoor_concert_roof missing led_curved_wall');
  assert.ok(roofTypes.has('rig_water_ballast'), 'outdoor_concert_roof missing rig_water_ballast');
  assert.ok(roofTypes.has('chain_hoist'), 'outdoor_concert_roof missing chain_hoist');
  assert.ok(roofTypes.has('rig_flight_case'), 'outdoor_concert_roof missing rig_flight_case');
});

test('Floor Mode in Builder supports textured venue floors including Parking Lot Tarmac and CAD edge outlines generate valid geometry', () => {
  const cadGridCfg = resolveSceneLightingConfig({
    mode: 'builder',
    displayPureMode: false,
    masterPower: false,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'parking_tarmac',
    skyMood: 'twilight',
    builderFloorMode: 'cad_grid',
  });
  assert.equal(cadGridCfg.isDaylightStudio, true);
  assert.equal(cadGridCfg.useTexturedFloorInStudio, false);

  const venueFloorCfg = resolveSceneLightingConfig({
    mode: 'builder',
    displayPureMode: false,
    masterPower: false,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'parking_tarmac',
    skyMood: 'twilight',
    builderFloorMode: 'venue_floor',
  });
  assert.equal(venueFloorCfg.isDaylightStudio, true);
  assert.equal(venueFloorCfg.useTexturedFloorInStudio, true);
  assert.equal(venueFloorCfg.allowStudioShadows, true);

  const parkingPreset = getArenaFloorPreset('parking_tarmac');
  assert.equal(parkingPreset.id, 'parking_tarmac');
  assert.equal(parkingPreset.outdoor, true);
  assert.ok(ARENA_FLOOR_PRESETS.some((p) => p.id === 'parking_tarmac'));

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const outlineGeo = buildMergedOutlineGeometry([boxGeo]);
  assert.ok(outlineGeo, 'buildMergedOutlineGeometry must return geometry for a cube');
  assert.equal(outlineGeo.attributes.position.count, 24);
  boxGeo.dispose();
  outlineGeo.dispose();
});

test('individual line_array speakers stack one-by-one on subwoofers, on each other, and hang under flybars', () => {
  const subBlock: VoxelBlock = {
    id: 'sub-1',
    type: 'subwoofer',
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
  };
  const onSubSnap = solveMagneticSnap({
    selectedType: 'line_array',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [0, 0.95, 0],
    hitBlockId: 'sub-1',
    hitNormal: [0, 1, 0],
    existingBlocks: [subBlock],
  });
  assert.ok(onSubSnap);
  assert.equal(onSubSnap.snapKind, 'speaker');
  assert.ok(Math.abs(onSubSnap.x - 0) < 0.01);
  assert.ok(Math.abs(onSubSnap.y - 0.95) < 0.01);
  assert.ok(Math.abs(onSubSnap.z - 0) < 0.01);

  const cab1: VoxelBlock = {
    id: 'cab-1',
    type: 'line_array',
    gx: 0,
    gy: 0.95,
    gz: 0,
    rotY: 0,
  };
  const onCabTopSnap = solveMagneticSnap({
    selectedType: 'line_array',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [0, 1.23, 0],
    hitBlockId: 'cab-1',
    hitNormal: [0, 1, 0],
    existingBlocks: [subBlock, cab1],
  });
  assert.ok(onCabTopSnap);
  assert.equal(onCabTopSnap.snapKind, 'speaker');
  assert.ok(Math.abs(onCabTopSnap.y - 1.23) < 0.01);

  const flybar: VoxelBlock = {
    id: 'fly-1',
    type: 'truss_flybar',
    gx: 0,
    gy: 5.0,
    gz: 0,
    rotY: 0,
  };
  const underFlySnap = solveMagneticSnap({
    selectedType: 'line_array',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [0.78, 5.19, 0],
    hitBlockId: 'fly-1',
    hitNormal: [0, -1, 0],
    existingBlocks: [flybar],
  });
  assert.ok(underFlySnap);
  assert.equal(underFlySnap.snapKind, 'speaker');
  assert.ok(Math.abs(underFlySnap.x - 0.78) < 0.01);
  assert.ok(Math.abs(underFlySnap.y - 4.91) < 0.01);

  const hungCab1: VoxelBlock = {
    id: 'hung-1',
    type: 'line_array',
    gx: 0.78,
    gy: 4.91,
    gz: 0,
    rotY: 0,
  };
  const underCabSnap = solveMagneticSnap({
    selectedType: 'line_array',
    stageConfig: TEST_STAGE_CFG,
    ledConfig: TEST_LED_CFG,
    trussSpanLength: 1,
    rotY: 0,
    cursorPt: [0.78, 4.91, 0],
    hitBlockId: 'hung-1',
    hitNormal: [0, -1, 0],
    existingBlocks: [flybar, hungCab1],
  });
  assert.ok(underCabSnap);
  assert.equal(underCabSnap.snapKind, 'speaker');
  assert.ok(Math.abs(underCabSnap.y - 4.63) < 0.01);
});

test('LED wall shader, geometry Z-clearance, and CAD outline shader prevent distant rear-truss overlap', () => {
  const mat = createLedWallShaderMaterial();
  assert.equal(mat.polygonOffset, true);
  assert.ok(mat.polygonOffsetFactor < 0);
  assert.ok(mat.polygonOffsetUnits < 0);
  mat.dispose();

  const glowTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const wallInst = createVoxelBlockInstance(
    {
      id: 'led-depth-1',
      type: 'led_wall',
      gx: 0,
      gy: 0,
      gz: 0,
      rotY: 0,
      ledW: 4,
      ledH: 2,
    },
    glowTex
  );
  const ledTarget = wallInst.root.userData.ledScreenTarget as { mesh: THREE.Mesh } | undefined;
  assert.ok(ledTarget?.mesh, 'led_wall must expose ledScreenTarget.mesh');
  const screenZ = ledTarget.mesh.position.z;

  const tmpBox = new THREE.Box3();
  wallInst.root.updateWorldMatrix(true, true);
  wallInst.root.traverse((obj) => {
    if (obj === ledTarget.mesh) return;
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.excludeFromBounds || obj.userData?.isCollider) return;
    tmpBox.setFromObject(obj);
    assert.ok(
      tmpBox.max.z <= screenZ - 0.025,
      `Cabinet/hardware mesh (${tmpBox.max.z.toFixed(4)}) must stay >=2.5cm behind LED screen (${screenZ.toFixed(4)})`
    );
  });
  wallInst.dispose();
  glowTex.dispose();

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const edgeGeo = buildMergedOutlineGeometry([boxGeo]);
  assert.ok(edgeGeo);
  const batch = createInstancedCadOutlineBatch(edgeGeo, 4);
  const lineMat = batch.lines.material as THREE.ShaderMaterial;
  assert.ok(!lineMat.vertexShader.includes('0.00075 * clipPos.w'));
  assert.ok(lineMat.vertexShader.includes('clamp('));
  batch.dispose();
  edgeGeo.dispose();
  boxGeo.dispose();
});

test('Scene floor, optical glass, decals, and camera jib lens have clean depth & Z-clearance', () => {
  assert.equal(SHARED_DICHROIC_GLASS_MAT.transparent, true);
  assert.equal(SHARED_DICHROIC_GLASS_MAT.depthWrite, false);
  assert.equal(SHARED_OPTICAL_GLASS_MAT.transparent, true);
  assert.equal(SHARED_OPTICAL_GLASS_MAT.depthWrite, false);
  assert.equal(SHARED_LASER_HAZARD_MAT.polygonOffset, true);
  assert.ok(SHARED_LASER_HAZARD_MAT.polygonOffsetFactor < 0);

  const env = buildStageEnvironment(1);
  const floor = env.group.getObjectByName('venue-floor') as THREE.Mesh | undefined;
  assert.ok(floor, 'venue-floor mesh must exist');
  const floorMat = floor.material as THREE.MeshStandardMaterial;
  assert.equal(floorMat.polygonOffset, true);
  assert.ok(floorMat.polygonOffsetFactor > 0);
  env.dispose();

  const glowTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  const jibInst = buildBonusProModelInstance(
    'rig_camera_jib',
    {
      id: 'jib-check-1',
      type: 'rig_camera_jib',
      gx: 0,
      gy: 0,
      gz: 0,
      rotY: 0,
    },
    glowTex
  );
  let lensZ = -Infinity;
  let matteBoxMaxZ = -Infinity;
  jibInst.root.traverse((obj: THREE.Object3D) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.material === SHARED_DICHROIC_GLASS_MAT && obj.geometry instanceof THREE.CircleGeometry) {
      lensZ = obj.position.z;
    }
    if (obj.geometry instanceof THREE.BoxGeometry && obj.position.z > 0.35 && obj.position.z < 0.5) {
      matteBoxMaxZ = Math.max(matteBoxMaxZ, obj.position.z + (obj.geometry.parameters.depth ?? 0) * 0.5);
    }
  });
  assert.ok(lensZ > matteBoxMaxZ, `Camera lens (${lensZ}) must sit in front of matte box (${matteBoxMaxZ})`);
  jibInst.dispose();
  glowTex.dispose();
});

test('Stage Lab upgrades: stage_lab_sunset lighting, stage_lab_arena preset, crimson line_array & dolly subwoofer build cleanly', () => {
  const sunsetCfg = resolveSceneLightingConfig({
    mode: 'builder',
    displayPureMode: false,
    masterPower: false,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'parking_tarmac',
    skyMood: 'stage_lab_sunset',
    builderFloorMode: 'venue_floor',
  });
  assert.equal(sunsetCfg.isDaylightStudio, true);
  assert.equal(sunsetCfg.useTexturedFloorInStudio, true);
  assert.equal(sunsetCfg.bgHex, 0xc2410c);

  const stageLabBlocks = instantiateStageTemplate('stage_lab_arena').blocks;
  const types = new Set(stageLabBlocks.map((b) => b.type));
  assert.ok(stageLabBlocks.length >= 90, 'stage_lab_arena should populate a full festival rig');
  assert.ok(types.has('rig_sleeve_block'), 'stage_lab_arena missing rig_sleeve_block');
  assert.ok(types.has('rig_concrete_ballast'), 'stage_lab_arena missing rig_concrete_ballast');
  assert.ok(types.has('rig_distro_rack'), 'stage_lab_arena missing rig_distro_rack');
  assert.ok(types.has('audio_cdj_table_pro'), 'stage_lab_arena missing audio_cdj_table_pro');
  assert.ok(types.has('line_array'), 'stage_lab_arena missing line_array');
  assert.ok(types.has('subwoofer'), 'stage_lab_arena missing subwoofer');

  const laTmpl = getOrBuildBatchedTemplate({
    id: 'test-la-red',
    type: 'line_array',
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
  });
  assert.ok(laTmpl && laTmpl.layers.length >= 4, 'line_array must retain chassis, grille, side handle, and Speakon jumper cable layers');

  const subTmpl = getOrBuildBatchedTemplate({
    id: 'test-sub-dolly',
    type: 'subwoofer',
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
  });
  assert.ok(subTmpl && subTmpl.layers.length >= 4, 'subwoofer must include cabinet, grille, caster board, and orange caster wheel layers');

  const wedgeTmpl = getOrBuildBatchedTemplate({
    id: 'test-wedge-red',
    type: 'monitor_wedge',
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
  });
  assert.ok(wedgeTmpl && wedgeTmpl.layers.length >= 4, 'monitor_wedge must include crimson body, grille, trim, and copper jumper cable');

  const sunsetBuilderCfg = resolveSceneLightingConfig({
    mode: 'builder',
    displayPureMode: false,
    masterPower: false,
    workLightEnabled: true,
    hazeDensity: 0.4,
    floorPreset: 'parking_tarmac',
    skyMood: 'stage_lab_sunset',
  });
  assert.equal(sunsetBuilderCfg.bgHex, 0xc2410c);
  assert.equal(sunsetBuilderCfg.keyColorHex, 0xfff3e0);
  assert.ok(sunsetBuilderCfg.environmentIntensity >= 0.65);

  const glowTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  for (const type of [
    'audio_cardioid_sub_stack',
    'audio_delay_tower',
    'confetti_stadium_blower',
    'low_fog_chiller',
    'rig_sleeve_block',
    'rig_pa_bumper',
    'foh_booth',
  ] as const) {
    const inst = createVoxelBlockInstance(
      { id: `sl-${type}`, type, gx: 0, gy: 0, gz: 0, rotY: 0 },
      glowTex
    );
    const box = inst.root.userData.localSolidBox as THREE.Box3 | undefined;
    assert.ok(box && box.min.y >= -0.02, `${type} solidBox.min.y must stay grounded (>= -0.02)`);
    inst.dispose();
  }
  glowTex.dispose();

  for (const meta of STAGE_TEMPLATES) {
    if (meta.id === 'empty_arena') continue;
    const tBlocks = instantiateStageTemplate(meta.id).blocks;
    const tTypes = new Set(tBlocks.map((b) => b.type));
    assert.ok(
      tTypes.has('rig_distro_rack'),
      `${meta.id} should include Stage Lab touring rig_distro_rack`
    );
    assert.ok(
      tTypes.has('rig_flight_case'),
      `${meta.id} should include touring rig_flight_case`
    );
    assert.ok(
      tTypes.has('rig_concrete_ballast') || tTypes.has('rig_water_ballast'),
      `${meta.id} should include structural ballast counterweight`
    );
  }

  for (const preset of ARENA_FLOOR_PRESETS) {
    const builderSurface = resolveFloorSurfaceProperties(preset, true);
    assert.equal(builderSurface.roughness, 1.0, `${preset.id} Builder Mode floor must be fully matte`);
    assert.equal(builderSurface.metalness, 0.0, `${preset.id} Builder Mode floor must have zero metalness`);
    assert.equal(builderSurface.envMapIntensity, 0.0, `${preset.id} Builder Mode floor must have zero IBL reflection`);
    assert.equal(builderSurface.specularIntensity, 0.0, `${preset.id} Builder Mode floor must have zero specular glare`);
    assert.equal(builderSurface.useRoughnessMap, false, `${preset.id} Builder Mode floor must bypass glossy roughness maps`);

    const showSurface = resolveFloorSurfaceProperties(preset, false);
    assert.equal(showSurface.roughness, preset.roughness);
    assert.equal(showSurface.metalness, preset.metalness);
    assert.equal(showSurface.envMapIntensity, preset.envMapIntensity);
    assert.equal(showSurface.specularIntensity, 1.0);
    assert.equal(showSurface.useRoughnessMap, true);
  }
});



