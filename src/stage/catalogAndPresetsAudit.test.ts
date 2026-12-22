import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { computeSolidWorldBox, createVoxelBlockInstance } from './fixtureBuilders';
import { instantiateStageTemplate, STAGE_TEMPLATES } from './stageTemplates';
import {
  CATALOG_ITEMS,
  getDefaultDmxGroup,
  type AudioMetrics,
  type ConsoleState,
  type VoxelBlock,
} from '../types/stage';

function makeDummyTexture(): THREE.DataTexture {
  const tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

const DUMMY_AUDIO: AudioMetrics = {
  bass: 0.78,
  mid: 0.52,
  high: 0.61,
  energy: 0.7,
  beatPulse: 0.85,
  kickPulse: 0.95,
  snarePulse: 0.4,
  kickLift: 0.45,
  snareDip: 0.2,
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
    fireworksSeq: 0,
    fakeoutHold: false,
    momentaryBlackoutHold: false,
    bassShakeEnabled: false,
    ledBrandBanner: false,
    laserOcclusion: true,
    floorPreset: 'arena_marley',
    skyMood: 'night',
    beatSensitivity: 0.5,
    kickSyncEnabled: true,
    snareSyncEnabled: true,
    verticalTiltRange: 0.5,
    audioSyncOffsetMs: 0,
    autoDjEnabled: false,
    autoDjSensitivity: 0.65,
    autoDjDropMacrosEnabled: true,
    autoDjDetectedBpm: 0,
    mirrorRigEditing: false,
    laserSafetyEnabled: false,
    laserSafetyHeight: 1.8,
    ...overrides,
  };
}

test('every catalog model instantiates, exposes finite solid bounds without floor clipping, updates across modes, and disposes', () => {
  const glowTex = makeDummyTexture();
  const csOff = makeConsoleState({ masterPower: false, masterDimmer: 0 });
  const csOn = makeConsoleState({ masterPower: true, masterDimmer: 1.0 });
  const csBlinderStrobe = makeConsoleState({
    masterPower: true,
    masterDimmer: 1.0,
    ledBrightness: 1.6,
    beamZoom: 1.4,
    manualBlinderHold: true,
    manualStrobeHold: true,
    laserOverdriveHold: true,
    cryoBurst: true,
    sparksBurst: true,
    flamesBurst: true,
    prismGobo: true,
    chopShutter: true,
  });
  const c1 = new THREE.Color('#00f0ff');
  const c2 = new THREE.Color('#ff007f');

  const floorClippingViolations: string[] = [];

  for (const item of CATALOG_ITEMS) {
    const block: VoxelBlock = {
      id: `audit-${item.type}`,
      type: item.type,
      gx: 0,
      gy: 0,
      gz: 0,
      rotY: 0,
      calibration: {
        panOffset: 0.35,
        tiltOffset: -0.25,
        ledBrightness: 1.5,
        beamThickness: 1.5,
      },
    };

    const inst = createVoxelBlockInstance(block, glowTex);
    assert.ok(inst.root instanceof THREE.Group, `${item.type} root missing`);
    assert.ok(inst.hitBox, `${item.type} hitBox missing`);
    assert.ok(
      Number.isFinite(inst.boxW) &&
        Number.isFinite(inst.boxH) &&
        Number.isFinite(inst.boxD) &&
        inst.boxW > 0 &&
        inst.boxH > 0 &&
        inst.boxD > 0,
      `${item.type} invalid box dimensions (${inst.boxW}, ${inst.boxH}, ${inst.boxD})`
    );

    const solidBox = computeSolidWorldBox(inst.root);
    assert.ok(!solidBox.isEmpty(), `${item.type} has empty solid world box`);
    for (const val of [
      solidBox.min.x,
      solidBox.min.y,
      solidBox.min.z,
      solidBox.max.x,
      solidBox.max.y,
      solidBox.max.z,
    ]) {
      assert.ok(Number.isFinite(val), `${item.type} solid box has non-finite coordinate`);
    }

    if (solidBox.min.y < -0.02) {
      floorClippingViolations.push(`${item.type}: minY=${solidBox.min.y.toFixed(4)}`);
    }

    inst.update(0.1, 0.016, csOff, DUMMY_AUDIO, c1, c2, 0, 1, null, false);
    inst.update(1.2, 0.016, csOn, DUMMY_AUDIO, c1, c2, 0, 1, null, false);
    inst.update(2.4, 0.016, csBlinderStrobe, DUMMY_AUDIO, c1, c2, 0, 1, null, false);
    inst.dispose();
  }

  assert.deepEqual(
    floorClippingViolations,
    [],
    `Catalog items clip below floor at gy=0: ${floorClippingViolations.join(', ')}`
  );

  glowTex.dispose();
});

test('blinder DMX group, warm tungsten hold bypass, inverted clamps, and pan/tilt calibration work cleanly', () => {
  assert.equal(getDefaultDmxGroup('blinder'), 'B');

  const glowTex = makeDummyTexture();
  const c1 = new THREE.Color('#00f0ff');
  const c2 = new THREE.Color('#ff007f');

  const uprightBlock: VoxelBlock = {
    id: 'blinder-up',
    type: 'blinder',
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
    calibration: {
      panOffset: 0.5,
      tiltOffset: 0.4,
      beamThickness: 1.8,
      ledBrightness: 1.9,
    },
  };
  const uprightInst = createVoxelBlockInstance(uprightBlock, glowTex);

  // Even when movingHeads group is toggled OFF, manualBlinderHold must still flash warm tungsten when masterPower is ON
  const csBlinderHoldOnly = makeConsoleState({
    masterPower: true,
    activeGroups: {
      allLasers: true,
      ivlCurtains: true,
      skyLasers: true,
      beamBars: true,
      movingHeads: false,
      ledWall: true,
    },
    manualBlinderHold: true,
  });

  uprightInst.update(1.0, 0.016, csBlinderHoldOnly, DUMMY_AUDIO, c1, c2, 0, 1, null, false);

  let hasGlowingBulbMaterial = false;
  let hasVisibleBeamCone = false;
  let hasVisibleBeamConeOrSprite = false;
  uprightInst.root.traverse((obj) => {
    const mat = (obj as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (mat && 'emissiveIntensity' in mat && mat.emissiveIntensity >= 5.0) {
      hasGlowingBulbMaterial = true;
    }
    if (obj instanceof THREE.Mesh && obj.userData.excludeFromBounds && obj.visible) {
      hasVisibleBeamCone = true;
    }
    if ((obj instanceof THREE.Sprite || obj instanceof THREE.Mesh) && obj.visible) {
      if (obj instanceof THREE.Sprite && obj.scale.x > 1.7) {
        hasVisibleBeamConeOrSprite = true;
      }
    }
  });
  assert.ok(hasGlowingBulbMaterial, 'Blinder hold must drive boosted emissive intensity on cells');
  assert.ok(hasVisibleBeamCone, 'Blinder hold must illuminate wash cone');
  assert.ok(hasVisibleBeamConeOrSprite, 'Blinder hold must scale additive glow sprite with beamThickness');

  // Even at quiet idle (no bass/hold), powered-on blinder still visibly glows & shows warm wash
  uprightInst.update(1.2, 0.016, makeConsoleState({ masterPower: true, manualBlinderHold: false }), DUMMY_AUDIO, c1, c2, 0, 1, null, false);
  let idleConeVisible = false;
  uprightInst.root.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.userData.excludeFromBounds && obj.visible) {
      idleConeVisible = true;
    }
  });
  assert.ok(idleConeVisible, 'Powered-on blinder wash cone should glow softly at idle');

  // Inverted mount test: ensure rig builds cleanly with upward clamps & calibrated pivots
  const invertedBlock: VoxelBlock = {
    id: 'blinder-inv',
    type: 'blinder',
    gx: 0,
    gy: 4,
    gz: 0,
    rotY: 0,
    rotZ: Math.PI,
    calibration: {
      panOffset: -0.4,
      tiltOffset: 0.35,
      invertPan: true,
      invertTilt: true,
      beamThickness: 1.5,
      ledBrightness: 1.4,
    },
  };
  const invInst = createVoxelBlockInstance(invertedBlock, glowTex);
  invInst.update(1.5, 0.016, makeConsoleState({ masterPower: true, manualBlinderHold: true }), DUMMY_AUDIO, c1, c2, 0, 1, null, false);
  const invBox = computeSolidWorldBox(invInst.root);
  assert.ok(!invBox.isEmpty() && Number.isFinite(invBox.max.y));

  uprightInst.dispose();
  invInst.dispose();
  glowTex.dispose();
});

test('all 16 stage presets instantiate and build every block without throwing or invalid bounds', () => {
  const glowTex = makeDummyTexture();
  const cs = makeConsoleState({ masterPower: true, manualBlinderHold: true });
  const c1 = new THREE.Color('#00f0ff');
  const c2 = new THREE.Color('#ff007f');

  assert.equal(STAGE_TEMPLATES.length, 16);

  for (const tpl of STAGE_TEMPLATES) {
    const res = instantiateStageTemplate(tpl.id);
    for (const block of res.blocks) {
      const inst = createVoxelBlockInstance(block, glowTex);
      const box = computeSolidWorldBox(inst.root);
      assert.ok(!box.isEmpty(), `${tpl.id}:${block.type} empty solid bounds`);
      inst.update(0.8, 0.016, cs, DUMMY_AUDIO, c1, c2, 0, 1, null, false);
      inst.dispose();
    }
  }

  glowTex.dispose();
});
