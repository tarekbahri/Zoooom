import * as THREE from 'three';
import {
  COLOR_PALETTES,
  LED_COLOR_BANKS,
  type BonusProModelId,
  type ConsoleState,
  type FireworkLauncherModelId,
  type VoxelBlock,
} from '../types/stage';
import { resolveEffectiveCalibration } from './calibration';
import { createLedWallShaderMaterial, type VoxelBlockInstance } from './fixtureBuilders';
import { computeChopGate, resolvePieceFxConfig, type ResolvedPieceFx } from './fxResolver';
import { clipLocalLaserRay } from './laserOcclusion';
import {
  attachHeatsinkFins,
  attachOpticalReflectorLens,
  attachPressureManifold,
  attachRearNeutrikPanel,
  attachRiggingClamps,
  attachTouringSideHandles,
  createBeveledChassisGeometry,
  createSculptedYokeArmGeometry,
  SHARED_ANODIZED_BLACK_MAT,
  SHARED_BRASS_MAT,
  SHARED_BRUSHED_ALU_MAT,
  SHARED_POWDER_COAT_MAT,
} from './hardwareReplicas';
import {
  SHARED_ALUMINUM_TRUSS_MAT,
  SHARED_BODY_MAT,
  SHARED_CANOPY_DARK_MAT,
  SHARED_CONCRETE_MAT,
  SHARED_COPPER_CABLE_MAT,
  SHARED_DARK_MAT,
  SHARED_DIAMOND_TREAD_MAT,
  SHARED_DICHROIC_GLASS_MAT,
  SHARED_HEATSINK_MAT,
  SHARED_HEX_GRILLE_MAT,
  SHARED_LASER_HAZARD_MAT,
  SHARED_OPTICAL_GLASS_MAT,
  SHARED_ORANGE_CASTER_MAT,
  SHARED_POLYUREA_MAT,
  SHARED_ROE_REAR_MAT,
  SHARED_SPEAKER_LED_MAT,
  SHARED_STAGE_DECK_MAT,
  SHARED_STEEL_MAT,
  SHARED_TOURING_RED_MAT,
  SHARED_UNIT_BOX_GEO,
  SHARED_UNIT_WIRE_GEO,
  createInstancedLaserBeamMaterial,
  createLightweightBeamConeMaterial,
} from './sharedMaterials';
import {
  createCdj3000ScreenTexture,
  createControlConsoleUiTexture,
  createDjmA9ScreenTexture,
  createDmxOledTexture,
} from './stageTextures';

const _colA = new THREE.Color();
const _colB = new THREE.Color();
const _tmpCol = new THREE.Color();
const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();

// Shared bespoke PBR material swatches (varied metallic/matte roughness for realistic read)
const MAT_BRUSHED_GOLD = new THREE.MeshStandardMaterial({
  color: 0xd4a442,
  metalness: 0.88,
  roughness: 0.22,
});
const MAT_CHROME = new THREE.MeshStandardMaterial({
  color: 0xf1f5f9,
  metalness: 0.94,
  roughness: 0.14,
});
const MAT_CERAMIC_WHITE = new THREE.MeshStandardMaterial({
  color: 0xe6eaf0,
  metalness: 0.12,
  roughness: 0.34,
});
const MAT_OBSIDIAN_GLASS = new THREE.MeshStandardMaterial({
  color: 0x0b101b,
  metalness: 0.55,
  roughness: 0.12,
  envMapIntensity: 1.5,
});
const MAT_HAZARD_YELLOW = new THREE.MeshStandardMaterial({
  color: 0xeab308,
  metalness: 0.16,
  roughness: 0.48,
});
const MAT_SAFETY_RED = new THREE.MeshStandardMaterial({
  color: 0xdc2626,
  metalness: 0.24,
  roughness: 0.42,
});
const MAT_TIMBER_SKID = new THREE.MeshStandardMaterial({
  color: 0x5c422c,
  metalness: 0.04,
  roughness: 0.88,
});
const MAT_HDPE_TUBE = new THREE.MeshStandardMaterial({
  color: 0x1e2530,
  metalness: 0.12,
  roughness: 0.62,
});
const MAT_TINTED_GLASS = new THREE.MeshStandardMaterial({
  color: 0x162638,
  metalness: 0.28,
  roughness: 0.08,
  transparent: true,
  opacity: 0.52,
  depthWrite: false,
  side: THREE.DoubleSide,
});
const MAT_GOLD_VISOR = new THREE.MeshStandardMaterial({
  color: 0xf5c542,
  metalness: 0.96,
  roughness: 0.08,
  emissive: 0x1f3a52,
  emissiveIntensity: 0.22,
  envMapIntensity: 1.8,
});
const MAT_DRUM_SHELL = new THREE.MeshStandardMaterial({
  color: 0x1c2842,
  metalness: 0.58,
  roughness: 0.24,
});
const MAT_DRUM_HEAD = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  metalness: 0.05,
  roughness: 0.58,
});
const MAT_CARPET = new THREE.MeshStandardMaterial({
  color: 0x181920,
  metalness: 0.02,
  roughness: 0.95,
});
const MAT_LOUNGE_LEATHER = new THREE.MeshStandardMaterial({
  color: 0x262b38,
  metalness: 0.08,
  roughness: 0.64,
});

export function getBonusProModelDims(
  type: BonusProModelId | FireworkLauncherModelId
): { w: number; h: number; d: number } {
  switch (type) {
    // 3 Bonus Lasers
    case 'laser_matrix_wall_16':
      return { w: 3.2, h: 3.2, d: 0.56 };
    case 'laser_drone_pod':
      return { w: 1.8, h: 0.86, d: 1.8 };
    case 'laser_rotary_lighthouse':
      return { w: 1.36, h: 2.86, d: 1.36 };
    // 6 Bonus Pyro & Lighting FX + Grounded Firework Launchers
    case 'pyro_mortar_rack':
      return { w: 2.2, h: 1.15, d: 0.72 };
    case 'pyro_mine_box':
      return { w: 1.2, h: 0.52, d: 0.54 };
    case 'pyro_fan_rack':
      return { w: 2.35, h: 1.05, d: 0.62 };
    case 'pyro_truss_pod':
      return { w: 1.15, h: 0.48, d: 0.46 };
    case 'co2_cryo_bazooka':
      return { w: 0.96, h: 1.18, d: 1.1 };
    case 'bubble_snow_machine':
      return { w: 0.86, h: 0.78, d: 0.96 };
    case 'fx_followspot_pro':
      return { w: 1.05, h: 1.95, d: 1.85 };
    case 'fx_festoon_arch':
      return { w: 5.8, h: 4.2, d: 0.65 };
    // 6 Bonus Festival Scenic (ZERO skulls)
    case 'scenic_ferris_wheel':
      return { w: 10.8, h: 11.8, d: 3.6 };
    case 'scenic_medusa_jellyfish':
      return { w: 4.6, h: 5.6, d: 4.6 };
    case 'scenic_geodesic_dome':
      return { w: 6.4, h: 3.9, d: 6.4 };
    case 'scenic_astronaut_helmet':
      return { w: 3.8, h: 4.35, d: 3.6 };
    case 'scenic_neon_butterfly':
      return { w: 6.8, h: 4.5, d: 1.25 };
    case 'scenic_laser_pyramid':
      return { w: 6.2, h: 4.85, d: 6.2 };
    // 1 Bonus Ribbon LED
    case 'led_ribbon_wave':
      return { w: 7.6, h: 2.8, d: 1.65 };
    // 5 Bonus Pro Audio & Backline
    case 'audio_cardioid_sub_stack':
      return { w: 1.42, h: 2.25, d: 1.18 };
    case 'audio_cdj_table_pro':
      return { w: 2.8, h: 1.22, d: 1.06 };
    case 'audio_drum_kit_pro':
      return { w: 2.8, h: 1.75, d: 2.1 };
    case 'audio_synth_rig':
      return { w: 2.1, h: 1.56, d: 1.1 };
    case 'audio_delay_tower':
      return { w: 2.4, h: 7.6, d: 2.4 };
    // 3 Bonus Venue & Broadcast Rigging
    case 'rig_vip_skybox':
      return { w: 6.2, h: 4.6, d: 4.2 };
    case 'rig_camera_jib':
      return { w: 5.2, h: 4.0, d: 1.6 };
    case 'rig_spot_tower':
      return { w: 2.4, h: 6.8, d: 2.4 };
  }
}

function addPart(
  parent: THREE.Object3D,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  disposables: Array<{ dispose: () => void }>,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(px, py, pz);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  disposables.push(geo);
  return m;
}

function createShell(
  data: VoxelBlock,
  w: number,
  h: number,
  d: number,
  disposables: Array<{ dispose: () => void }>
) {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.order = 'YXZ';
  root.rotation.set(data.rotX ?? 0, data.rotY ?? 0, data.rotZ ?? 0);
  root.userData.blockId = data.id;
  root.userData.localSolidBox = new THREE.Box3(
    new THREE.Vector3(-w / 2, 0, -d / 2),
    new THREE.Vector3(w / 2, h, d / 2)
  );

  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBox = new THREE.Mesh(SHARED_UNIT_BOX_GEO, hitMat);
  hitBox.scale.set(w, h, d);
  hitBox.position.set(0, h / 2, 0);
  hitBox.userData.blockId = data.id;
  hitBox.userData.isCollider = true;
  hitBox.userData.excludeFromBounds = true;
  root.add(hitBox);
  disposables.push(hitMat);

  const wireMat = new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0,
    depthTest: true,
  });
  const highlightWire = new THREE.LineSegments(SHARED_UNIT_WIRE_GEO, wireMat);
  highlightWire.scale.set(w + 0.04, h + 0.04, d + 0.04);
  highlightWire.position.set(0, h / 2, 0);
  highlightWire.visible = false;
  highlightWire.userData.excludeFromBounds = true;
  root.add(highlightWire);
  disposables.push(wireMat);

  const setEraserHover = (hovered: boolean) => {
    highlightWire.visible = hovered;
    wireMat.color.setHex(hovered ? 0xf43f5e : 0x38bdf8);
    wireMat.opacity = hovered ? 0.92 : 0;
  };

  return { root, hitBox, highlightWire, setEraserHover };
}

function makeGlowMat(colorHex: number, disposables: Array<{ dispose: () => void }>): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    emissive: colorHex,
    emissiveIntensity: 0.25,
    roughness: 0.22,
    metalness: 0.1,
    toneMapped: false,
  });
  disposables.push(mat);
  return mat;
}

function createLaserBeamInstanced(
  count: number,
  radiusBase: number,
  radiusTip: number,
  disposables: Array<{ dispose: () => void }>
) {
  const geo = new THREE.CylinderGeometry(radiusTip, radiusBase, 1, 10, 1, true);
  geo.translate(0, 0.5, 0);
  const colBuf = new Float32Array(count * 3);
  const intBuf = new Float32Array(count);
  const colAttr = new THREE.InstancedBufferAttribute(colBuf, 3);
  const intAttr = new THREE.InstancedBufferAttribute(intBuf, 1);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  intAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aBeamColor', colAttr);
  geo.setAttribute('aBeamIntensity', intAttr);

  const mat = createInstancedLaserBeamMaterial();
  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  inst.renderOrder = 3;
  inst.userData.excludeFromBounds = true;
  disposables.push(geo, mat);
  return { inst, mat, colAttr, intAttr };
}

function resolveLaserColors(
  consoleState: ConsoleState,
  primary: THREE.Color,
  secondary: THREE.Color,
  pFx?: ResolvedPieceFx
) {
  if (pFx?.color) {
    _colA.set(pFx.color);
    _colB.set(pFx.secondaryColor ?? pFx.color);
    return;
  }
  if (consoleState.colorPalette === 'rainbow') {
    _colA.setHex(0x00ffcc);
    _colB.setHex(0xff22aa);
  } else if (consoleState.colorPalette !== 'custom' && COLOR_PALETTES[consoleState.colorPalette]) {
    _colA.copy(primary);
    _colB.copy(secondary);
  } else {
    _colA.copy(primary);
    _colB.copy(secondary);
  }
}

function isGroupLit(
  data: VoxelBlock,
  cs: ConsoleState,
  groupKey: keyof ConsoleState['activeGroups']
): { on: boolean; dimmer: number; cal: ReturnType<typeof resolveEffectiveCalibration>; pFx: ResolvedPieceFx } {
  const cal = resolveEffectiveCalibration(data, cs);
  const pFx = resolvePieceFxConfig(data, cs);
  const dmxOn = cs.dmxGroups ? cs.dmxGroups[cal.dmxGroup] !== false : true;
  const on = cs.masterPower && !cs.momentaryBlackoutHold && cs.activeGroups[groupKey] && dmxOn && pFx.enabled;
  const ledBright = THREE.MathUtils.clamp(
    (cal.ledBrightness ?? 1.0) * (cs.ledBrightness ?? 1.0),
    0.1,
    2.4
  );
  const dimmer = on ? Math.max(0, cs.masterDimmer * ledBright * pFx.intensityMul) : 0;
  return { on, dimmer, cal, pFx };
}

// ============================================================================
// MAIN DISPATCHER — ALL 24 PRO BONUS MODELS (ZERO SKULLS)
// ============================================================================
export function buildBonusProModelInstance(
  type: BonusProModelId | FireworkLauncherModelId,
  data: VoxelBlock,
  glowTexture: THREE.Texture
): VoxelBlockInstance {
  const dims = getBonusProModelDims(type);
  const disposables: Array<{ dispose: () => void }> = [];
  const { root, hitBox, highlightWire, setEraserHover } = createShell(
    data,
    dims.w,
    dims.h,
    dims.d,
    disposables
  );

  let customUpdate: VoxelBlockInstance['update'] = () => {};
  let extraDispose: (() => void) | null = null;
  const instObj: VoxelBlockInstance = {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: dims.w,
    boxH: dims.h,
    boxD: dims.d,
    update: (...args) => customUpdate(...args),
    setEraserHover,
    dispose() {
      if (extraDispose) extraDispose();
      for (const d of disposables) d.dispose();
    },
  };

  switch (type) {
    // ------------------------------------------------------------------------
    // 1. LASER MATRIX WALL 4x4 (16 APERTURES + SOLID OCCLUSION)
    // ------------------------------------------------------------------------
    case 'laser_matrix_wall_16': {
      // Heavy beveled aluminum outer frame + diagonal corner gussets + side handles + Neutrik rear processor + hazard badge
      addPart(root, createBeveledChassisGeometry(3.2, 0.16, 0.52, 0.014), SHARED_BRUSHED_ALU_MAT, disposables, 0, 0.08, 0);
      addPart(root, createBeveledChassisGeometry(3.2, 0.16, 0.52, 0.014), SHARED_BRUSHED_ALU_MAT, disposables, 0, 3.12, 0);
      addPart(root, createBeveledChassisGeometry(0.16, 3.04, 0.52, 0.014), SHARED_BRUSHED_ALU_MAT, disposables, -1.52, 1.6, 0);
      addPart(root, createBeveledChassisGeometry(0.16, 3.04, 0.52, 0.014), SHARED_BRUSHED_ALU_MAT, disposables, 1.52, 1.6, 0);
      for (const [gx, gy, rz] of [
        [-1.32, 0.28, Math.PI / 4],
        [1.32, 0.28, -Math.PI / 4],
        [-1.32, 2.92, -Math.PI / 4],
        [1.32, 2.92, Math.PI / 4],
      ]) {
        addPart(root, new THREE.BoxGeometry(0.08, 0.42, 0.18), SHARED_STEEL_MAT, disposables, gx, gy, 0, 0, 0, rz);
      }
      attachTouringSideHandles(root, 1.6, 1.6, 0);
      const rearFrameGeo = new THREE.BoxGeometry(2.92, 2.92, 0.24);
      const rUv = rearFrameGeo.attributes.uv;
      for (let i = 0; i < rUv.count; i++) rUv.setXY(i, rUv.getX(i) * 4, rUv.getY(i) * 4);
      addPart(root, rearFrameGeo, SHARED_ROE_REAR_MAT, disposables, 0, 1.6, -0.1);
      attachRearNeutrikPanel(root, 0.56, 0.4, -0.225, disposables, 1.1);
      addPart(root, new THREE.PlaneGeometry(0.32, 0.08), SHARED_LASER_HAZARD_MAT, disposables, 0, 0.08, 0.264);
      // Stabilizer feet
      addPart(root, new THREE.BoxGeometry(0.28, 0.1, 0.56), SHARED_POWDER_COAT_MAT, disposables, -1.25, 0.05, 0);
      addPart(root, new THREE.BoxGeometry(0.28, 0.1, 0.56), SHARED_POWDER_COAT_MAT, disposables, 1.25, 0.05, 0);

      const origins: Array<[number, number, number]> = [];
      const lensMats: THREE.MeshStandardMaterial[] = [];
      for (let r = 0; r < 4; r++) {
        for (let c = 0; c < 4; c++) {
          const px = -1.02 + c * 0.68;
          const py = 0.58 + r * 0.68;
          addPart(root, createBeveledChassisGeometry(0.56, 0.56, 0.26, 0.012), SHARED_POWDER_COAT_MAT, disposables, px, py, 0.05);
          addPart(root, new THREE.BoxGeometry(0.5, 0.5, 0.04), SHARED_HEATSINK_MAT, disposables, px, py, -0.09);
          addPart(root, new THREE.CylinderGeometry(0.16, 0.18, 0.08, 14), SHARED_BRUSHED_ALU_MAT, disposables, px, py, 0.2, Math.PI / 2);
          const lm = makeGlowMat(0x00f0ff, disposables);
          addPart(root, new THREE.CircleGeometry(0.12, 14), lm, disposables, px, py, 0.242);
          addPart(root, new THREE.CircleGeometry(0.135, 14), SHARED_DICHROIC_GLASS_MAT, disposables, px, py, 0.246);
          lensMats.push(lm);
          origins.push([px, py, 0.25]);
        }
      }

      const { inst, mat, colAttr, intAttr } = createLaserBeamInstanced(16, 0.026, 0.13, disposables);
      root.add(inst);
      extraDispose = () => inst.dispose();

      customUpdate = (time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer, cal, pFx } = isGroupLit(instObj.data, cs, 'allLasers');
        const active = on && cs.masterDimmer > 0.01;
        inst.visible = active;
        if (!active) {
          for (const lm of lensMats) lm.emissiveIntensity = 0.05;
          return;
        }
        root.updateMatrixWorld();
        resolveLaserColors(cs, primary, secondary, pFx);
        const spd = (0.7 + cs.movementSpeed * 1.8) * pFx.speedMul;
        const haze = cs.hazeDensity ?? 0.45;
        mat.uniforms.uHaze.value = haze;
        const strobeOn = Boolean(cs.manualStrobeHold);
        mat.uniforms.uOverdrive.value = Math.min(1, audio.bass * 0.65 + (strobeOn ? 0.5 : 0));
        const maxDist = 26 * (0.85 + Math.min(1.5, cal.beamThickness) * 0.15);
        const chopGate = pFx.chop ? computeChopGate(time, pFx.speedMul) : 1;
        const strobeMul = (strobeOn ? (Math.sin(time * 48) > 0 ? 1.3 : 0.08) : 1.0) * chopGate;
        const pat = pFx.laserPattern !== 'inherit' ? pFx.laserPattern : null;

        for (let i = 0; i < 16; i++) {
          const r = Math.floor(i / 4);
          const c = i % 4;
          const [ox, oy, oz] = origins[i];
          const nx = (c - 1.5) / 1.5;
          const ny = (r - 1.5) / 1.5;
          let dx = 0;
          let dy = 0;
          if (pat === 'single_beam') {
            dx = Math.sin(time * spd * 0.55) * 0.08;
            dy = Math.cos(time * spd * 0.45) * 0.05 + 0.04;
          } else if (pat === 'sine_wave_sheet') {
            dx = nx * 0.44 * pFx.spreadMul;
            dy = Math.sin(time * spd * 1.6 + c * 0.72) * 0.12 + 0.05;
          } else if (pat === 'liquid_sky') {
            dx = nx * 0.52 * pFx.spreadMul;
            dy = Math.sin(time * spd * 0.9 + r * 0.2) * 0.16 + 0.04;
          } else if (pat === 'fan') {
            dx = nx * 0.48 * pFx.spreadMul;
            dy = ny * 0.08 + 0.04;
          } else if (pat === 'tunnel') {
            const breath = (0.24 + Math.sin(time * spd * 1.1) * 0.16) * pFx.spreadMul;
            dx = nx * breath;
            dy = ny * breath + 0.06;
          } else if (pat === 'x_beams') {
            dx = (r % 2 === 0 ? 1 : -1) * Math.sin(time * spd * 1.3 + c * 0.3) * 0.34 * pFx.spreadMul;
            dy = Math.sin(time * spd * 0.7 + i * 0.25) * 0.18;
          } else if (pat === 'kaleidoscope') {
            const ang = time * spd * 1.1 + i * (Math.PI / 8);
            dx = Math.cos(ang) * 0.32 * pFx.spreadMul;
            dy = Math.sin(ang) * 0.24 * pFx.spreadMul + 0.05;
          } else {
            const mode = Math.floor(time * 0.22) % 3;
            if (mode === 0) {
              dx = Math.sin(time * spd + r * 0.45) * 0.28 * pFx.spreadMul + nx * 0.06;
              dy = Math.cos(time * spd * 0.8 + c * 0.45) * 0.16 + 0.05;
            } else if (mode === 1) {
              const breath = (0.24 + Math.sin(time * spd * 1.1) * 0.18) * pFx.spreadMul;
              dx = nx * breath;
              dy = ny * breath + 0.06;
            } else {
              dx = (r % 2 === 0 ? 1 : -1) * Math.sin(time * spd * 1.3 + c * 0.3) * 0.34 * pFx.spreadMul;
              dy = Math.sin(time * spd * 0.7 + i * 0.25) * 0.18;
            }
          }
          _dir.set(
            (dx + cal.panOffset * 0.45) * (cal.invertPan ? -1 : 1),
            (dy + cal.tiltOffset * 0.45) * (cal.invertTilt ? -1 : 1),
            1.0
          ).normalize();
          const tCol = (r + c) / 6;
          _tmpCol.copy(_colA).lerp(_colB, tCol);
          const pulse = (0.78 + audio.high * 0.35 + audio.bass * 0.28) * dimmer * strobeMul;
          const len = clipLocalLaserRay(
            root.matrixWorld,
            ox,
            oy,
            oz,
            _dir.x,
            _dir.y,
            _dir.z,
            maxDist,
            instObj.data.id,
            _tmpCol.r,
            _tmpCol.g,
            _tmpCol.b,
            pulse,
            0.34
          );
          _quat.setFromUnitVectors(_up, _dir);
          _pos.set(ox, oy, oz);
          const beamWidth = Math.max(0.45, Math.min(2.2, (cal.beamThickness ?? 1.0) * (pat === 'single_beam' ? 1.35 : 1)));
          _scl.set(beamWidth, len, beamWidth);
          _mat4.compose(_pos, _quat, _scl);
          inst.setMatrixAt(i, _mat4);
          colAttr.setXYZ(i, _tmpCol.r, _tmpCol.g, _tmpCol.b);
          intAttr.setX(i, pulse * 0.92);
          lensMats[i].emissive.copy(_tmpCol);
          lensMats[i].emissiveIntensity = 1.6 * pulse;
        }
        inst.instanceMatrix.needsUpdate = true;
        colAttr.needsUpdate = true;
        intAttr.needsUpdate = true;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 2. LASER DRONE POD (HEXACOPTER + 8 OCCLUDED SCANNING BEAMS)
    // ------------------------------------------------------------------------
    case 'laser_drone_pod': {
      // Carbon beveled central hub + gimbal optical payload + tubular landing skids
      addPart(root, new THREE.CylinderGeometry(0.38, 0.32, 0.26, 8), SHARED_BODY_MAT, disposables, 0, 0.46, 0);
      addPart(root, new THREE.SphereGeometry(0.22, 14, 10), SHARED_STEEL_MAT, disposables, 0, 0.27, 0);
      attachOpticalReflectorLens(root, 0.095, 0, 0.24, 0.18, Math.PI / 2, true, disposables);
      // Twin tubular carbon landing skids
      addPart(root, new THREE.CylinderGeometry(0.026, 0.026, 0.98, 10), SHARED_STEEL_MAT, disposables, -0.34, 0.03, 0, Math.PI / 2);
      addPart(root, new THREE.CylinderGeometry(0.026, 0.026, 0.98, 10), SHARED_STEEL_MAT, disposables, 0.34, 0.03, 0, Math.PI / 2);
      addPart(root, new THREE.CylinderGeometry(0.022, 0.024, 0.38, 8), SHARED_STEEL_MAT, disposables, -0.28, 0.22, -0.24, 0, 0, -0.22);
      addPart(root, new THREE.CylinderGeometry(0.022, 0.024, 0.38, 8), SHARED_STEEL_MAT, disposables, -0.28, 0.22, 0.24, 0, 0, -0.22);
      addPart(root, new THREE.CylinderGeometry(0.022, 0.024, 0.38, 8), SHARED_STEEL_MAT, disposables, 0.28, 0.22, -0.24, 0, 0, 0.22);
      addPart(root, new THREE.CylinderGeometry(0.022, 0.024, 0.38, 8), SHARED_STEEL_MAT, disposables, 0.28, 0.22, 0.24, 0, 0, 0.22);

      const navMat = makeGlowMat(0x00f0ff, disposables);
      addPart(root, new THREE.TorusGeometry(0.4, 0.025, 8, 24), navMat, disposables, 0, 0.48, 0, Math.PI / 2);

      const rotors: THREE.Object3D[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const ax = Math.cos(a) * 0.66;
        const az = Math.sin(a) * 0.66;
        // Tapered carbon tubular boom arm + brushless motor bell
        addPart(root, new THREE.CylinderGeometry(0.022, 0.034, 0.68, 8), SHARED_DARK_MAT, disposables, ax * 0.5, 0.52, az * 0.5, 0, -a, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10), SHARED_ALUMINUM_TRUSS_MAT, disposables, ax, 0.56, az);
        const bladeGrp = new THREE.Group();
        bladeGrp.position.set(ax, 0.63, az);
        addPart(bladeGrp, new THREE.BoxGeometry(0.46, 0.008, 0.042), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0, 0, 0.14);
        addPart(bladeGrp, new THREE.BoxGeometry(0.042, 0.008, 0.46), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0, 0, 0, 0, 0.14);
        addPart(bladeGrp, new THREE.ConeGeometry(0.028, 0.045, 10), SHARED_BRASS_MAT, disposables, 0, 0.025, 0);
        addPart(bladeGrp, new THREE.TorusGeometry(0.24, 0.014, 6, 18), SHARED_BODY_MAT, disposables, 0, 0, 0, Math.PI / 2);
        root.add(bladeGrp);
        rotors.push(bladeGrp);
      }

      const { inst, mat, colAttr, intAttr } = createLaserBeamInstanced(8, 0.022, 0.12, disposables);
      root.add(inst);
      extraDispose = () => inst.dispose();

      customUpdate = (time, dt, cs, audio, primary, secondary) => {
        const { on, dimmer, pFx } = isGroupLit(instObj.data, cs, 'allLasers');
        for (let i = 0; i < rotors.length; i++) {
          rotors[i].rotation.y += (i % 2 === 0 ? 1 : -1) * dt * 24 * pFx.speedMul;
        }
        navMat.emissive.set(pFx.color ?? primary);
        navMat.emissiveIntensity = on ? 1.4 * dimmer : 0.12;
        inst.visible = on && dimmer > 0.01;
        if (!inst.visible) return;
        root.updateMatrixWorld();
        resolveLaserColors(cs, primary, secondary, pFx);
        mat.uniforms.uHaze.value = cs.hazeDensity ?? 0.45;
        mat.uniforms.uOverdrive.value = Math.min(1, audio.high * 0.6);
        const spin = time * (0.8 + cs.movementSpeed * 2.1) * pFx.speedMul;
        const chop = pFx.chop ? computeChopGate(time, pFx.speedMul) : 1;
        const pat = pFx.laserPattern !== 'inherit' ? pFx.laserPattern : null;
        const conePitch = -0.32 - Math.sin(time * 1.4 * pFx.speedMul) * 0.28;
        for (let i = 0; i < 8; i++) {
          if (pat === 'single_beam') {
            _dir.set(Math.sin(time * 1.1 * pFx.speedMul) * 0.12, -0.78, Math.cos(time * 0.9 * pFx.speedMul) * 0.12).normalize();
          } else if (pat === 'sine_wave_sheet') {
            const nx = (i - 3.5) / 3.5;
            _dir.set(nx * 0.55 * pFx.spreadMul, -0.58 + Math.sin(time * 2.5 * pFx.speedMul + i * 0.65) * 0.2, 0.52).normalize();
          } else {
            const a = spin + (i / 8) * Math.PI * 2;
            const spread = pFx.spreadMul;
            _dir.set(Math.cos(a) * Math.cos(conePitch) * spread, Math.sin(conePitch), Math.sin(a) * Math.cos(conePitch) * spread).normalize();
          }
          _tmpCol.copy(i % 2 === 0 ? _colA : _colB);
          const intensity = (0.8 + audio.bass * 0.35) * dimmer * chop;
          const len = clipLocalLaserRay(
            root.matrixWorld,
            0,
            0.26,
            0,
            _dir.x,
            _dir.y,
            _dir.z,
            24,
            instObj.data.id,
            _tmpCol.r,
            _tmpCol.g,
            _tmpCol.b,
            intensity,
            0.3
          );
          _quat.setFromUnitVectors(_up, _dir);
          _pos.set(0, 0.26, 0);
          _scl.set(pat === 'single_beam' ? 1.35 : 1, len, pat === 'single_beam' ? 1.35 : 1);
          _mat4.compose(_pos, _quat, _scl);
          inst.setMatrixAt(i, _mat4);
          colAttr.setXYZ(i, _tmpCol.r, _tmpCol.g, _tmpCol.b);
          intAttr.setX(i, intensity);
        }
        inst.instanceMatrix.needsUpdate = true;
        colAttr.needsUpdate = true;
        intAttr.needsUpdate = true;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 3. LASER ROTARY LIGHTHOUSE (360° DUAL-TIER BEACON + OCCLUSION)
    // ------------------------------------------------------------------------
    case 'laser_rotary_lighthouse': {
      addPart(root, new THREE.CylinderGeometry(0.62, 0.68, 0.22, 16), SHARED_STEEL_MAT, disposables, 0, 0.11, 0);
      addPart(root, new THREE.CylinderGeometry(0.36, 0.48, 1.52, 12), SHARED_BODY_MAT, disposables, 0, 0.98, 0);
      // 4 structural pedestal gusset fins + rear Neutrik bay
      for (let g = 0; g < 4; g++) {
        const ga = (g / 4) * Math.PI * 2 + Math.PI / 4;
        addPart(root, new THREE.BoxGeometry(0.045, 0.34, 0.16), SHARED_ANODIZED_BLACK_MAT, disposables, Math.cos(ga) * 0.48, 0.32, Math.sin(ga) * 0.48, 0, -ga + Math.PI / 2);
      }
      attachRearNeutrikPanel(root, 0.38, 0.45, -0.46, disposables, 0.85);
      // Ribbed heatsink fins
      for (let f = 0; f < 5; f++) {
        addPart(root, new THREE.TorusGeometry(0.41 - f * 0.015, 0.025, 6, 18), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0.62 + f * 0.24, 0, Math.PI / 2);
      }
      addPart(root, new THREE.CylinderGeometry(0.44, 0.44, 0.64, 18), SHARED_OPTICAL_GLASS_MAT, disposables, 0, 2.08, 0);
      // 6 vertical stainless protective cage rods around beacon glass
      for (let r = 0; r < 6; r++) {
        const ra = (r / 6) * Math.PI * 2;
        addPart(root, new THREE.CylinderGeometry(0.012, 0.012, 0.66, 8), SHARED_STEEL_MAT, disposables, Math.cos(ra) * 0.46, 2.08, Math.sin(ra) * 0.46);
      }
      addPart(root, new THREE.CylinderGeometry(0.28, 0.48, 0.26, 16), SHARED_STEEL_MAT, disposables, 0, 2.54, 0);
      addPart(root, new THREE.CylinderGeometry(0.03, 0.04, 0.22, 8), MAT_CHROME, disposables, 0, 2.75, 0);

      const coreMat = makeGlowMat(0x22d3ee, disposables);
      const turret = new THREE.Group();
      turret.position.set(0, 2.08, 0);
      addPart(turret, new THREE.CylinderGeometry(0.22, 0.22, 0.48, 12), coreMat, disposables);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        addPart(turret, new THREE.CylinderGeometry(0.055, 0.065, 0.16, 8), SHARED_STEEL_MAT, disposables, Math.cos(a) * 0.25, 0.08, Math.sin(a) * 0.25, 0, -a, Math.PI / 2);
        addPart(turret, new THREE.BoxGeometry(0.016, 0.08, 0.09), MAT_CHROME, disposables, Math.cos(a) * 0.28, -0.06, Math.sin(a) * 0.28, 0, -a, 0.35);
      }
      root.add(turret);

      const { inst, mat, colAttr, intAttr } = createLaserBeamInstanced(12, 0.032, 0.18, disposables);
      root.add(inst);
      extraDispose = () => inst.dispose();

      customUpdate = (time, dt, cs, audio, primary, secondary) => {
        const { on, dimmer, pFx } = isGroupLit(instObj.data, cs, 'allLasers');
        const speed = (0.65 + cs.movementSpeed * 1.9) * pFx.speedMul;
        const pat = pFx.laserPattern !== 'inherit' ? pFx.laserPattern : null;
        if (on) turret.rotation.y += dt * (pat === 'single_beam' ? 0 : speed);
        coreMat.emissive.set(pFx.color ?? primary);
        coreMat.emissiveIntensity = on ? 1.8 * dimmer : 0.08;
        inst.visible = on && dimmer > 0.01;
        if (!inst.visible) return;
        root.updateMatrixWorld();
        resolveLaserColors(cs, primary, secondary, pFx);
        mat.uniforms.uHaze.value = cs.hazeDensity ?? 0.45;
        mat.uniforms.uOverdrive.value = Math.min(1, audio.bass * 0.7);
        const chop = pFx.chop ? computeChopGate(time, pFx.speedMul) : 1;
        for (let i = 0; i < 12; i++) {
          const isUpper = i < 6;
          const idx = i % 6;
          const oy = isUpper ? 2.18 : 1.96;
          let ox = 0;
          let oz = 0.34;
          if (pat === 'single_beam') {
            const yaw = Math.sin(time * speed * 0.6) * 0.14;
            const pitch = 0.06 + Math.cos(time * speed * 0.5) * 0.04;
            ox = Math.sin(yaw) * 0.34;
            oz = Math.cos(yaw) * 0.34;
            _dir.set(Math.sin(yaw), pitch, Math.cos(yaw)).normalize();
          } else if (pat === 'sine_wave_sheet') {
            const nx = (idx - 2.5) / 2.5;
            const yaw = nx * 0.52 * pFx.spreadMul;
            const elev = Math.sin(time * speed * 1.5 + idx * 0.65) * 0.15;
            ox = Math.sin(yaw) * 0.34;
            oz = Math.cos(yaw) * 0.34;
            _dir.set(Math.sin(yaw), elev, Math.cos(yaw)).normalize();
          } else {
            const a = (isUpper ? 1 : -1) * time * speed + (idx / 6) * Math.PI * 2;
            const elev = isUpper ? 0.14 + Math.sin(time * 1.2 + idx) * 0.1 : -0.08 + Math.cos(time * 1.1 + idx) * 0.08;
            ox = Math.cos(a) * 0.34;
            oz = Math.sin(a) * 0.34;
            _dir.set(Math.cos(a) * Math.cos(elev), Math.sin(elev), Math.sin(a) * Math.cos(elev)).normalize();
          }
          _tmpCol.copy(isUpper ? _colA : _colB);
          const intensity = (0.88 + audio.high * 0.32) * dimmer * chop;
          const len = clipLocalLaserRay(
            root.matrixWorld,
            ox,
            oy,
            oz,
            _dir.x,
            _dir.y,
            _dir.z,
            30,
            instObj.data.id,
            _tmpCol.r,
            _tmpCol.g,
            _tmpCol.b,
            intensity,
            0.38
          );
          _quat.setFromUnitVectors(_up, _dir);
          _pos.set(ox, oy, oz);
          _scl.set(pat === 'single_beam' ? 1.35 : 1, len, pat === 'single_beam' ? 1.35 : 1);
          _mat4.compose(_pos, _quat, _scl);
          inst.setMatrixAt(i, _mat4);
          colAttr.setXYZ(i, _tmpCol.r, _tmpCol.g, _tmpCol.b);
          intAttr.setX(i, intensity);
        }
        inst.instanceMatrix.needsUpdate = true;
        colAttr.needsUpdate = true;
        intAttr.needsUpdate = true;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 4. PYRO MORTAR RACK (10 FANNED HDPE TUBES — FIRES REAL AERIAL SHELLS!)
    // ------------------------------------------------------------------------
    case 'pyro_mortar_rack': {
      // Heavy steel & timber skid base + Class 1.3G hazard labeling & beveled steel braces
      addPart(root, new THREE.BoxGeometry(2.16, 0.1, 0.68), MAT_TIMBER_SKID, disposables, 0, 0.05, 0);
      addPart(root, createBeveledChassisGeometry(2.2, 0.06, 0.06, 0.008), SHARED_POWDER_COAT_MAT, disposables, 0, 0.64, -0.26);
      addPart(root, createBeveledChassisGeometry(2.2, 0.06, 0.06, 0.008), SHARED_POWDER_COAT_MAT, disposables, 0, 0.64, 0.26);
      addPart(root, createBeveledChassisGeometry(0.08, 0.72, 0.6, 0.008), SHARED_STEEL_MAT, disposables, -1.04, 0.42, 0);
      addPart(root, createBeveledChassisGeometry(0.08, 0.72, 0.6, 0.008), SHARED_STEEL_MAT, disposables, 1.04, 0.42, 0);
      addPart(root, new THREE.BoxGeometry(1.9, 0.05, 0.04), MAT_HAZARD_YELLOW, disposables, 0, 0.36, 0.28);
      addPart(root, new THREE.PlaneGeometry(0.3, 0.07), SHARED_LASER_HAZARD_MAT, disposables, -0.68, 0.36, 0.305);

      // 10 fanned 4-inch HDPE mortar tubes (2 rows of 5) with brushed aluminum collars + steel strap clamps + igniter leads
      for (let row = 0; row < 2; row++) {
        const rz = row === 0 ? -0.14 : 0.14;
        for (let t = 0; t < 5; t++) {
          const norm = (t - 2) / 2;
          const tiltZ = -norm * 0.26;
          const px = norm * 0.74;
          addPart(root, new THREE.CylinderGeometry(0.082, 0.086, 0.96, 12), MAT_HDPE_TUBE, disposables, px, 0.56, rz, 0, 0, tiltZ);
          addPart(root, new THREE.TorusGeometry(0.086, 0.008, 6, 12), SHARED_STEEL_MAT, disposables, px, 0.64, rz, Math.PI / 2, tiltZ);
          addPart(root, new THREE.TorusGeometry(0.082, 0.012, 6, 12), SHARED_BRUSHED_ALU_MAT, disposables, px - Math.sin(tiltZ) * 0.47, 0.56 + Math.cos(tiltZ) * 0.47, rz, Math.PI / 2, tiltZ);
        }
      }

      // Digital DMX firing relay cue box + brass keyswitch + Neutrik DMX & armed LED
      addPart(root, createBeveledChassisGeometry(0.32, 0.22, 0.18, 0.01), MAT_SAFETY_RED, disposables, 0.72, 0.22, 0.3);
      addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.025, 10), SHARED_BRASS_MAT, disposables, 0.63, 0.24, 0.395, Math.PI / 2);
      attachRearNeutrikPanel(root, 0.28, 0.22, -0.292, disposables, 0.7);
      const ledMat = makeGlowMat(0xf59e0b, disposables);
      addPart(root, new THREE.SphereGeometry(0.032, 8, 8), ledMat, disposables, 0.76, 0.26, 0.395);

      let lastSeq = 0;
      let flashEnv = 0;
      customUpdate = (time, dt, cs) => {
        const pFx = resolvePieceFxConfig(instObj.data, cs);
        const seq = cs.fireworksSeq ?? 0;
        if (seq !== lastSeq) {
          lastSeq = seq;
          flashEnv = 1.0;
        }
        flashEnv = Math.max(0, flashEnv - dt * 1.4);
        const pulseActive = pFx.enabled && (pFx.pyroMode === 'active' || (pFx.pyroMode === 'pulse' && Math.sin(time * 5 * pFx.speedMul) > 0));
        ledMat.emissive.setHex(
          !pFx.enabled ? 0x110000 : flashEnv > 0.05 || pulseActive ? 0xffef99 : cs.masterPower ? 0xff4500 : 0x220000
        );
        ledMat.emissiveIntensity = !pFx.enabled ? 0.05 : flashEnv > 0.05 ? 3.5 : pulseActive ? 2.4 * pFx.intensityMul : cs.masterPower ? 0.9 : 0.05;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 5. PYRO MINE BOX (5-SHOT FANNED STAGE MINE POD)
    // ------------------------------------------------------------------------
    case 'pyro_mine_box': {
      addPart(root, createBeveledChassisGeometry(1.18, 0.26, 0.52, 0.012), SHARED_POWDER_COAT_MAT, disposables, 0, 0.13, 0);
      addPart(root, new THREE.BoxGeometry(1.2, 0.06, 0.54), MAT_HAZARD_YELLOW, disposables, 0, 0.04, 0);
      attachTouringSideHandles(root, 0.59, 0.14, 0);
      attachRearNeutrikPanel(root, 0.36, 0.14, -0.262, disposables, 0.85);
      for (let i = 0; i < 5; i++) {
        const norm = (i - 2) / 2;
        const tilt = -norm * 0.34;
        addPart(root, new THREE.CylinderGeometry(0.065, 0.072, 0.28, 12), MAT_CHROME, disposables, norm * 0.42, 0.34, 0, 0, 0, tilt);
        addPart(root, new THREE.CylinderGeometry(0.074, 0.074, 0.03, 12), SHARED_BRASS_MAT, disposables, norm * 0.42, 0.24, 0, 0, 0, tilt);
      }
      const armedMat = makeGlowMat(0xef4444, disposables);
      addPart(root, new THREE.BoxGeometry(0.14, 0.05, 0.02), armedMat, disposables, 0, 0.16, 0.265);
      customUpdate = (time, _dt, cs) => {
        const pFx = resolvePieceFxConfig(instObj.data, cs);
        const pulse = pFx.pyroMode === 'pulse' ? (Math.sin(time * 5 * pFx.speedMul) > 0 ? 2.6 : 0.25) : pFx.pyroMode === 'active' ? 2.8 : 1.4;
        armedMat.emissiveIntensity = cs.masterPower && pFx.enabled ? pulse * pFx.intensityMul : 0.05;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 5B. PYRO FAN RACK (8-SHOT WIDE-ANGLE FESTIVAL FAN MATRIX)
    // ------------------------------------------------------------------------
    case 'pyro_fan_rack': {
      addPart(root, new THREE.BoxGeometry(2.3, 0.08, 0.58), MAT_TIMBER_SKID, disposables, 0, 0.04, 0);
      addPart(root, createBeveledChassisGeometry(2.14, 0.24, 0.44, 0.012), SHARED_POWDER_COAT_MAT, disposables, 0, 0.2, 0);
      addPart(root, new THREE.BoxGeometry(1.96, 0.05, 0.03), MAT_HAZARD_YELLOW, disposables, 0, 0.22, 0.225);
      addPart(root, new THREE.PlaneGeometry(0.32, 0.075), SHARED_LASER_HAZARD_MAT, disposables, -0.72, 0.22, 0.245);
      attachTouringSideHandles(root, 1.07, 0.2, 0);
      attachRearNeutrikPanel(root, 0.42, 0.2, -0.222, disposables, 0.8);

      // 8 wide-angle fanned mortar barrels (-36° to +36°) with aluminum muzzle collars
      for (let t = 0; t < 8; t++) {
        const norm = (t - 3.5) / 3.5; // -1..+1
        const tiltZ = -norm * 0.54;
        const px = norm * 0.78;
        const barrelY = 0.54;
        addPart(
          root,
          new THREE.CylinderGeometry(0.064, 0.07, 0.78, 12),
          MAT_HDPE_TUBE,
          disposables,
          px,
          barrelY,
          0,
          0,
          0,
          tiltZ
        );
        addPart(
          root,
          new THREE.TorusGeometry(0.065, 0.011, 6, 12),
          SHARED_BRUSHED_ALU_MAT,
          disposables,
          px - Math.sin(tiltZ) * 0.39,
          barrelY + Math.cos(tiltZ) * 0.39,
          0,
          Math.PI / 2,
          tiltZ
        );
      }

      // DMX cue firing relay box + keyswitch + armed LED
      addPart(root, createBeveledChassisGeometry(0.3, 0.18, 0.16, 0.01), MAT_SAFETY_RED, disposables, 0.82, 0.17, 0.25);
      addPart(root, new THREE.CylinderGeometry(0.014, 0.014, 0.025, 10), SHARED_BRASS_MAT, disposables, 0.74, 0.18, 0.335, Math.PI / 2);
      const fanLedMat = makeGlowMat(0xf59e0b, disposables);
      addPart(root, new THREE.SphereGeometry(0.028, 8, 8), fanLedMat, disposables, 0.86, 0.2, 0.335);

      let lastSeq = 0;
      let flashEnv = 0;
      customUpdate = (time, dt, cs) => {
        const pFx = resolvePieceFxConfig(instObj.data, cs);
        const seq = cs.fireworksSeq ?? 0;
        if (seq !== lastSeq) {
          lastSeq = seq;
          flashEnv = 1.0;
        }
        flashEnv = Math.max(0, flashEnv - dt * 1.4);
        const pulseActive = pFx.enabled && (pFx.pyroMode === 'active' || (pFx.pyroMode === 'pulse' && Math.sin(time * 5 * pFx.speedMul) > 0));
        fanLedMat.emissive.setHex(
          !pFx.enabled ? 0x110000 : flashEnv > 0.05 || pulseActive ? 0xfff0a8 : cs.masterPower ? 0xff5a1f : 0x220000
        );
        fanLedMat.emissiveIntensity = !pFx.enabled ? 0.05 : flashEnv > 0.05 ? 3.8 : pulseActive ? 2.6 * pFx.intensityMul : cs.masterPower ? 1.1 : 0.05;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 5C. PYRO TRUSS POD (CLAMPABLE 4-SHOT OVERHEAD TRUSS FIREWORKS POD)
    // ------------------------------------------------------------------------
    case 'pyro_truss_pod': {
      // Base mount plate + twin truss clamp yokes (minY >= 0.01 cleanly above floor)
      addPart(root, createBeveledChassisGeometry(1.12, 0.16, 0.42, 0.012), SHARED_POWDER_COAT_MAT, disposables, 0, 0.14, 0);
      attachRiggingClamps(root, [-0.38, 0.38], 0.055, 0, disposables, true);
      addPart(root, new THREE.BoxGeometry(0.96, 0.035, 0.025), MAT_HAZARD_YELLOW, disposables, 0, 0.14, 0.215);
      attachRearNeutrikPanel(root, 0.32, 0.14, -0.212, disposables, 0.78);

      // 4 angled chrome/brass comet barrels + ignition collars
      for (let i = 0; i < 4; i++) {
        const norm = (i - 1.5) / 1.5; // -1..+1
        const tiltZ = -norm * 0.36;
        const px = norm * 0.34;
        addPart(
          root,
          new THREE.CylinderGeometry(0.055, 0.062, 0.26, 12),
          MAT_CHROME,
          disposables,
          px,
          0.3,
          0,
          0,
          0,
          tiltZ
        );
        addPart(
          root,
          new THREE.CylinderGeometry(0.066, 0.066, 0.032, 12),
          SHARED_BRASS_MAT,
          disposables,
          px,
          0.22,
          0,
          0,
          0,
          tiltZ
        );
      }
      const trussLedMat = makeGlowMat(0xf97316, disposables);
      addPart(root, new THREE.BoxGeometry(0.12, 0.045, 0.02), trussLedMat, disposables, 0, 0.15, 0.22);

      let lastSeq = 0;
      let flashEnv = 0;
      customUpdate = (time, dt, cs) => {
        const pFx = resolvePieceFxConfig(instObj.data, cs);
        const seq = cs.fireworksSeq ?? 0;
        if (seq !== lastSeq) {
          lastSeq = seq;
          flashEnv = 1.0;
        }
        flashEnv = Math.max(0, flashEnv - dt * 1.6);
        const pulseActive = pFx.enabled && (pFx.pyroMode === 'active' || (pFx.pyroMode === 'pulse' && Math.sin(time * 5 * pFx.speedMul) > 0));
        trussLedMat.emissive.setHex(
          !pFx.enabled ? 0x110000 : flashEnv > 0.05 || pulseActive ? 0xfff3b0 : cs.masterPower ? 0xff4500 : 0x220000
        );
        trussLedMat.emissiveIntensity = !pFx.enabled ? 0.05 : flashEnv > 0.05 ? 3.6 : pulseActive ? 2.5 * pFx.intensityMul : cs.masterPower ? 1.2 : 0.05;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 6. CO2 CRYO BAZOOKA (DUAL BARREL + MANIFOLD + ANIMATED CRYO PLUME)
    // ------------------------------------------------------------------------
    case 'co2_cryo_bazooka': {
      addPart(root, createBeveledChassisGeometry(0.76, 0.14, 0.72, 0.012), SHARED_POWDER_COAT_MAT, disposables, 0, 0.07, 0);
      attachTouringSideHandles(root, 0.38, 0.07, 0);
      attachRearNeutrikPanel(root, 0.34, 0.08, -0.362, disposables, 0.8);
      attachPressureManifold(root, 0.26, 0.16, 0.22, disposables, -0.1);
      addPart(root, createSculptedYokeArmGeometry(0.16, 0.62, 0.11), SHARED_ANODIZED_BLACK_MAT, disposables, -0.32, 0.12, 0);
      addPart(root, createSculptedYokeArmGeometry(0.16, 0.62, 0.11), SHARED_ANODIZED_BLACK_MAT, disposables, 0.32, 0.12, 0);
      const barrelGrp = new THREE.Group();
      barrelGrp.position.set(0, 0.66, 0);
      addPart(barrelGrp, createBeveledChassisGeometry(0.54, 0.28, 0.52, 0.012), SHARED_POWDER_COAT_MAT, disposables, 0, 0, -0.04);
      for (const bx of [-0.14, 0.14]) {
        addPart(barrelGrp, new THREE.CylinderGeometry(0.085, 0.1, 0.78, 14), SHARED_BRUSHED_ALU_MAT, disposables, bx, 0.02, 0.32, Math.PI / 2);
        addPart(barrelGrp, new THREE.CylinderGeometry(0.105, 0.085, 0.09, 14), SHARED_ANODIZED_BLACK_MAT, disposables, bx, 0.02, 0.71, Math.PI / 2);
        for (let r = 0; r < 3; r++) {
          addPart(barrelGrp, new THREE.TorusGeometry(0.094, 0.008, 6, 16), SHARED_STEEL_MAT, disposables, bx, 0.02, 0.16 + r * 0.18);
        }
      }
      addPart(barrelGrp, new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10), SHARED_BRASS_MAT, disposables, 0, 0.18, -0.1);
      // Volumetric dual CO2 jet plumes
      const plumeMat = createLightweightBeamConeMaterial(false, { uvOriginAtZero: true });
      plumeMat.uniforms.uColor.value.setHex(0xdcf6ff);
      const plumeGeo = new THREE.CylinderGeometry(0.82, 0.11, 5.8, 24, 3, true);
      plumeGeo.translate(0, 2.9, 0);
      plumeGeo.rotateX(Math.PI / 2);
      const pL = new THREE.Mesh(plumeGeo, plumeMat);
      pL.position.set(-0.14, 0.02, 0.72);
      pL.userData.excludeFromBounds = true;
      const pR = new THREE.Mesh(plumeGeo, plumeMat);
      pR.position.set(0.14, 0.02, 0.72);
      pR.userData.excludeFromBounds = true;
      barrelGrp.add(pL, pR);
      disposables.push(plumeGeo, plumeMat);
      root.add(barrelGrp);

      let env = 0;
      customUpdate = (time, dt, cs, _audio, primary) => {
        const pFx = resolvePieceFxConfig(instObj.data, cs);
        const firing =
          cs.masterPower &&
          !cs.momentaryBlackoutHold &&
          pFx.enabled &&
          (Boolean(cs.cryoBurst) ||
            pFx.pyroMode === 'active' ||
            (pFx.pyroMode === 'pulse' && Math.sin(time * 4.5 * pFx.speedMul) > 0.05));
        env = THREE.MathUtils.damp(env, firing ? 1 : 0, firing ? 14 : 4, dt);
        barrelGrp.rotation.x = -0.58 + Math.sin(time * (0.6 + cs.movementSpeed) * pFx.speedMul) * 0.18;
        pL.visible = env > 0.02;
        pR.visible = env > 0.02;
        if (env > 0.02) {
          const flutter = 0.88 + Math.sin(time * 42 * pFx.speedMul) * 0.12;
          pL.scale.set(0.85 + env * 0.3, 0.85 + env * 0.3, 0.35 + env * 0.85 * flutter);
          pR.scale.set(0.85 + env * 0.3, 0.85 + env * 0.3, 0.35 + env * 0.85 * flutter);
          if (pFx.color) {
            plumeMat.uniforms.uColor.value.set(pFx.color);
          } else {
            plumeMat.uniforms.uColor.value.setHex(0xe4f8ff).lerp(primary, 0.18);
          }
          plumeMat.uniforms.uIntensity.value = Math.min(1.4, env * 0.92 * pFx.intensityMul);
        }
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 7. BUBBLE / SNOW ATMOSPHERIC BLOWER (DRIFTING LIT PARTICLES)
    // ------------------------------------------------------------------------
    case 'bubble_snow_machine': {
      addPart(root, createBeveledChassisGeometry(0.66, 0.44, 0.64, 0.014), SHARED_POWDER_COAT_MAT, disposables, 0, 0.34, -0.08);
      addPart(root, new THREE.CylinderGeometry(0.18, 0.24, 0.42, 16), SHARED_BRUSHED_ALU_MAT, disposables, 0, 0.36, 0.38, Math.PI / 2);
      // Concentric wire guard rings + 6-blade internal blower impeller
      for (const gr of [0.11, 0.17]) {
        addPart(root, new THREE.TorusGeometry(gr, 0.008, 6, 16), SHARED_STEEL_MAT, disposables, 0, 0.36, 0.59);
      }
      for (let b = 0; b < 6; b++) {
        const ba = (b / 6) * Math.PI * 2;
        addPart(root, new THREE.BoxGeometry(0.12, 0.028, 0.01), SHARED_ANODIZED_BLACK_MAT, disposables, Math.cos(ba) * 0.085, 0.36 + Math.sin(ba) * 0.085, 0.50, 0.32, 0, ba);
      }
      addPart(root, new THREE.BoxGeometry(0.32, 0.28, 0.24), MAT_TINTED_GLASS, disposables, 0, 0.66, -0.18);
      addPart(root, new THREE.CylinderGeometry(0.032, 0.032, 0.028, 10), SHARED_BRASS_MAT, disposables, 0.09, 0.81, -0.18);
      addPart(root, createBeveledChassisGeometry(0.76, 0.08, 0.52, 0.01), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 0.04, 0);
      addPart(root, new THREE.BoxGeometry(0.08, 0.44, 0.08), MAT_HAZARD_YELLOW, disposables, -0.36, 0.28, 0);
      addPart(root, new THREE.BoxGeometry(0.08, 0.44, 0.08), MAT_HAZARD_YELLOW, disposables, 0.36, 0.28, 0);
      attachTouringSideHandles(root, 0.33, 0.34, -0.08);
      attachRearNeutrikPanel(root, 0.36, 0.28, -0.402, disposables, 0.85);

      const pCount = 96;
      const pPos = new Float32Array(pCount * 3);
      const pSeeds = new Float32Array(pCount * 3);
      for (let i = 0; i < pCount; i++) {
        pSeeds[i * 3] = Math.random();
        pSeeds[i * 3 + 1] = (Math.random() - 0.5) * 2.8;
        pSeeds[i * 3 + 2] = 0.6 + Math.random() * 5.2;
      }
      const pGeo = new THREE.BufferGeometry();
      const pAttr = new THREE.BufferAttribute(pPos, 3);
      pAttr.setUsage(THREE.DynamicDrawUsage);
      pGeo.setAttribute('position', pAttr);
      const pMat = new THREE.PointsMaterial({
        color: 0xe6f4ff,
        map: glowTexture,
        size: 0.26,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const pts = new THREE.Points(pGeo, pMat);
      pts.userData.excludeFromBounds = true;
      pts.frustumCulled = false;
      root.add(pts);
      disposables.push(pGeo, pMat);

      customUpdate = (time, _dt, cs, _audio, primary) => {
        const { on, dimmer, pFx } = isGroupLit(instObj.data, cs, 'movingHeads');
        pts.visible = on && dimmer > 0.05;
        if (!pts.visible) return;
        if (pFx.color) {
          pMat.color.set(pFx.color);
        } else {
          pMat.color.setHex(0xf0f9ff).lerp(primary, 0.32);
        }
        pMat.opacity = Math.min(1, 0.45 + 0.35 * dimmer);
        for (let i = 0; i < pCount; i++) {
          const ph = (time * 0.28 * pFx.speedMul + pSeeds[i * 3]) % 1;
          const dist = 0.55 + ph * pSeeds[i * 3 + 2];
          pPos[i * 3] = pSeeds[i * 3 + 1] * ph + Math.sin(time * 2.4 * pFx.speedMul + i) * 0.28;
          pPos[i * 3 + 1] = 0.42 + Math.sin(ph * Math.PI) * 1.15 - ph * ph * 1.4;
          pPos[i * 3 + 2] = dist;
        }
        pAttr.needsUpdate = true;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 8. FX FOLLOWSPOT PRO (ROBERT JULIAT STYLE + PARABOLIC OPTICS & HEATSINK)
    // ------------------------------------------------------------------------
    case 'fx_followspot_pro': {
      // Heavy tripod base + spreader struts + rubberized floor feet + yoke stirrup
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        addPart(root, new THREE.CylinderGeometry(0.032, 0.036, 0.78, 8), SHARED_STEEL_MAT, disposables, Math.cos(a) * 0.28, 0.24, Math.sin(a) * 0.28, Math.sin(a) * 0.82, 0, -Math.cos(a) * 0.82);
        addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.36, 6), SHARED_BRUSHED_ALU_MAT, disposables, Math.cos(a) * 0.16, 0.34, Math.sin(a) * 0.16, Math.sin(a) * 1.48, 0, -Math.cos(a) * 1.48);
        addPart(root, new THREE.CylinderGeometry(0.044, 0.052, 0.036, 10), SHARED_ANODIZED_BLACK_MAT, disposables, Math.cos(a) * 0.54, 0.018, Math.sin(a) * 0.54);
      }
      addPart(root, new THREE.CylinderGeometry(0.055, 0.07, 1.32, 12), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 0.86, 0);
      addPart(root, createBeveledChassisGeometry(0.46, 0.07, 0.24, 0.01), SHARED_BRUSHED_ALU_MAT, disposables, 0, 1.48, 0);
      addPart(root, createSculptedYokeArmGeometry(0.09, 0.22, 0.06), SHARED_ANODIZED_BLACK_MAT, disposables, -0.23, 1.48, 0);
      addPart(root, createSculptedYokeArmGeometry(0.09, 0.22, 0.06), SHARED_ANODIZED_BLACK_MAT, disposables, 0.23, 1.48, 0);

      const head = new THREE.Group();
      head.position.set(0, 1.66, 0);
      addPart(head, createBeveledChassisGeometry(0.44, 0.36, 1.18, 0.014), SHARED_POWDER_COAT_MAT, disposables, 0, 0, -0.06);
      attachHeatsinkFins(head, 0.42, 0.06, 0.5, 6, 0, 0.2, -0.2, true);
      attachRearNeutrikPanel(head, 0.34, 0, -0.652, disposables, 0.85);
      addPart(head, new THREE.CylinderGeometry(0.16, 0.19, 0.54, 16), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 0, 0.68, Math.PI / 2);
      addPart(head, new THREE.BoxGeometry(0.48, 0.4, 0.08), MAT_HAZARD_YELLOW, disposables, 0, 0, 0.52);
      // Iris / shutter / dimmer control lever handles on optical chassis
      for (const lz of [0.16, 0.32]) {
        addPart(head, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 8), SHARED_BRASS_MAT, disposables, 0.24, 0.14, lz, 0, 0, -0.6);
      }
      // Rear operator pan/tilt handles
      addPart(head, new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), SHARED_BRUSHED_ALU_MAT, disposables, 0.26, 0, -0.58, Math.PI / 2);
      addPart(head, new THREE.CylinderGeometry(0.02, 0.02, 0.42, 8), SHARED_BRUSHED_ALU_MAT, disposables, -0.26, 0, -0.58, Math.PI / 2);

      const lensMat = makeGlowMat(0xfff7e6, disposables);
      addPart(head, new THREE.CircleGeometry(0.145, 16), lensMat, disposables, 0, 0, 0.945);
      attachOpticalReflectorLens(head, 0.16, 0, 0, 0.945, Math.PI / 2, false, disposables);

      const beamMat = createLightweightBeamConeMaterial(true, { uvOriginAtZero: true });
      const beamGeo = new THREE.CylinderGeometry(1.85, 0.16, 22, 28, 3, true);
      beamGeo.translate(0, 11, 0);
      beamGeo.rotateX(Math.PI / 2);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, 0, 0.96);
      beam.userData.excludeFromBounds = true;
      head.add(beam);
      disposables.push(beamGeo, beamMat);
      root.add(head);

      customUpdate = (time, _dt, cs, audio, primary) => {
        const { on, dimmer, cal, pFx } = isGroupLit(instObj.data, cs, 'movingHeads');
        const spd = (0.45 + cs.movementSpeed * 0.8) * pFx.speedMul;
        const lm = pFx.lightMode;
        const panMul = lm === 'sweep' ? 1.55 : lm === 'circle' ? 1.25 : 1.0;
        const panRaw = Math.sin(time * spd) * 0.42 * panMul * pFx.spreadMul + cal.panOffset * 0.85;
        const tiltRaw =
          (lm === 'circle' ? 0.14 + Math.cos(time * spd) * 0.18 : 0.12 + Math.cos(time * 0.5 * pFx.speedMul) * 0.08) -
          cal.tiltOffset * 0.65;
        head.rotation.y = cal.invertPan ? -panRaw : panRaw;
        head.rotation.x = cal.invertTilt ? -tiltRaw : tiltRaw;
        const modeWide = lm === 'wash' ? 1.38 : lm === 'blinder' ? 1.55 : 1.0;
        const beamThick = THREE.MathUtils.clamp(
          (cs.beamZoom ?? 1.0) * (cal.beamThickness ?? 1.0) * pFx.spreadMul * modeWide,
          0.35,
          2.6
        );
        beam.scale.set(beamThick, beamThick, 1);
        const strobeGate =
          lm === 'strobe' || cs.manualStrobeHold
            ? Math.sin(time * 42 * pFx.speedMul) > 0
              ? 1.45
              : 0.04
            : pFx.chop
              ? computeChopGate(time, pFx.speedMul)
              : 1;
        const blindBoost = lm === 'blinder' ? 1.65 : 1;
        const effDim = dimmer * strobeGate * blindBoost;
        beam.visible = on && effDim > 0.02;
        if (pFx.color) {
          _tmpCol.set(pFx.color);
        } else {
          _tmpCol.setHex(0xfff6e5).lerp(primary, 0.22);
        }
        lensMat.emissive.copy(_tmpCol);
        lensMat.emissiveIntensity = on ? 2.4 * effDim : 0.08;
        if (beam.visible) {
          beamMat.uniforms.uColor.value.copy(_tmpCol);
          beamMat.uniforms.uIntensity.value = Math.min(
            1.15,
            (0.34 + audio.high * 0.16) * effDim * (0.5 + (cs.hazeDensity ?? 0.45))
          );
        }
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 9. FX FESTOON ARCH (WARM EDISON BULB FESTIVAL CATENARY)
    // ------------------------------------------------------------------------
    case 'fx_festoon_arch': {
      addPart(root, new THREE.CylinderGeometry(0.28, 0.32, 0.12, 12), SHARED_STEEL_MAT, disposables, -2.75, 0.06, 0);
      addPart(root, new THREE.CylinderGeometry(0.28, 0.32, 0.12, 12), SHARED_STEEL_MAT, disposables, 2.75, 0.06, 0);
      addPart(root, new THREE.CylinderGeometry(0.065, 0.085, 4.1, 10), SHARED_BODY_MAT, disposables, -2.75, 2.1, 0);
      addPart(root, new THREE.CylinderGeometry(0.065, 0.085, 4.1, 10), SHARED_BODY_MAT, disposables, 2.75, 2.1, 0);
      // Catenary cable curve
      const curvePts: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        const x = -2.75 + t * 5.5;
        const sag = 4 * t * (1 - t) * 0.85;
        curvePts.push(new THREE.Vector3(x, 4.05 - sag, 0));
      }
      const catCurve = new THREE.CatmullRomCurve3(curvePts);
      addPart(root, new THREE.TubeGeometry(catCurve, 28, 0.02, 6, false), SHARED_DARK_MAT, disposables);

      const bulbMats: THREE.MeshStandardMaterial[] = [];
      const bulbCount = 15;
      for (let i = 0; i < bulbCount; i++) {
        const t = (i + 0.5) / bulbCount;
        const pt = catCurve.getPoint(t);
        addPart(root, new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), SHARED_DARK_MAT, disposables, pt.x, pt.y - 0.07, 0);
        addPart(root, new THREE.CylinderGeometry(0.032, 0.026, 0.06, 8), MAT_BRUSHED_GOLD, disposables, pt.x, pt.y - 0.15, 0);
        const bm = makeGlowMat(0xffbe55, disposables);
        addPart(root, new THREE.SphereGeometry(0.075, 10, 8), bm, disposables, pt.x, pt.y - 0.24, 0);
        bulbMats.push(bm);
      }

      customUpdate = (time, _dt, cs, audio, primary) => {
        const { on, dimmer, pFx } = isGroupLit(instObj.data, cs, 'movingHeads');
        const chop = pFx.chop ? computeChopGate(time, pFx.speedMul) : pFx.lightMode === 'strobe' ? (Math.sin(time * 38 * pFx.speedMul) > 0 ? 1.5 : 0.05) : 1;
        for (let i = 0; i < bulbMats.length; i++) {
          const wave = 0.72 + 0.28 * Math.sin(time * 2.8 * pFx.speedMul + i * 0.65);
          if (pFx.color) {
            _tmpCol.set(pFx.color);
          } else {
            _tmpCol.setHex(0xffb94d).lerp(primary, 0.12);
          }
          bulbMats[i].emissive.copy(_tmpCol);
          bulbMats[i].emissiveIntensity = on ? (1.55 * wave + audio.bass * 0.6) * dimmer * chop : 0.1;
        }
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 10. SCENIC FERRIS WHEEL (COACHELLA / EDC ICONIC LANDMARK)
    // ------------------------------------------------------------------------
    case 'scenic_ferris_wheel': {
      const hubY = 6.2;
      const radius = 4.95;
      // Heavy steel base pads + twin A-frame support legs + horizontal gusset tie-beam
      for (const side of [-1, 1]) {
        const sz = side * 1.15;
        addPart(root, createBeveledChassisGeometry(5.6, 0.24, 0.75, 0.025), SHARED_STEEL_MAT, disposables, 0, 0.12, sz);
        addPart(root, new THREE.CylinderGeometry(0.14, 0.18, 6.65, 12), SHARED_ALUMINUM_TRUSS_MAT, disposables, -1.35, 3.25, sz * 0.78, 0, 0, -0.39);
        addPart(root, new THREE.CylinderGeometry(0.14, 0.18, 6.65, 12), SHARED_ALUMINUM_TRUSS_MAT, disposables, 1.35, 3.25, sz * 0.78, 0, 0, 0.39);
        addPart(root, new THREE.CylinderGeometry(0.08, 0.08, 3.3, 8), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 2.2, sz * 0.85, 0, 0, Math.PI / 2);
      }
      // Horizontal hub axle
      addPart(root, new THREE.CylinderGeometry(0.32, 0.32, 2.7, 18), SHARED_STEEL_MAT, disposables, 0, hubY, 0, Math.PI / 2);

      const wheel = new THREE.Group();
      wheel.position.set(0, hubY, 0);
      root.add(wheel);

      const rimGlowMat = makeGlowMat(0x00f0ff, disposables);
      const spokeGlowMat = makeGlowMat(0xff2a85, disposables);
      const hubGlowMat = makeGlowMat(0xffcf56, disposables);

      // Double structural outer rims + inner concentric ring
      for (const rz of [-0.62, 0.62]) {
        addPart(wheel, new THREE.TorusGeometry(radius, 0.11, 8, 40), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0, rz);
        addPart(wheel, new THREE.TorusGeometry(radius * 0.96, 0.045, 6, 40), rimGlowMat, disposables, 0, 0, rz * 1.04);
        addPart(wheel, new THREE.TorusGeometry(radius * 0.56, 0.06, 6, 28), SHARED_STEEL_MAT, disposables, 0, 0, rz);
      }
      addPart(wheel, new THREE.CylinderGeometry(0.76, 0.76, 1.55, 20), hubGlowMat, disposables, 0, 0, 0, Math.PI / 2);

      const gondolas: THREE.Group[] = [];
      const gondolaCount = 12;
      const cabHullGeo = createBeveledChassisGeometry(0.86, 0.42, 0.9, 0.06);
      const cabRoofGeo = createBeveledChassisGeometry(0.9, 0.12, 0.94, 0.035);
      disposables.push(cabHullGeo, cabRoofGeo);
      for (let i = 0; i < gondolaCount; i++) {
        const a = (i / gondolaCount) * Math.PI * 2;
        const gx = Math.cos(a) * radius;
        const gy = Math.sin(a) * radius;
        // Twin spokes + illuminated neon spoke bar
        for (const rz of [-0.58, 0.58]) {
          addPart(wheel, new THREE.BoxGeometry(radius, 0.07, 0.07), SHARED_ALUMINUM_TRUSS_MAT, disposables, gx * 0.5, gy * 0.5, rz, 0, 0, a);
        }
        addPart(wheel, new THREE.BoxGeometry(radius * 0.88, 0.045, 0.045), spokeGlowMat, disposables, gx * 0.5, gy * 0.5, 0.66, 0, 0, a);
        addPart(wheel, new THREE.CylinderGeometry(0.05, 0.05, 1.32, 8), SHARED_STEEL_MAT, disposables, gx, gy, 0, Math.PI / 2);

        const cab = new THREE.Group();
        cab.position.set(gx, gy, 0);
        addPart(cab, new THREE.BoxGeometry(0.05, 0.36, 0.05), SHARED_STEEL_MAT, disposables, 0, -0.18, -0.35);
        addPart(cab, new THREE.BoxGeometry(0.05, 0.36, 0.05), SHARED_STEEL_MAT, disposables, 0, -0.18, 0.35);
        addPart(cab, cabRoofGeo, MAT_CERAMIC_WHITE, disposables, 0, -0.22, 0);
        addPart(cab, cabHullGeo, MAT_CERAMIC_WHITE, disposables, 0, -0.58, 0);
        addPart(cab, new THREE.BoxGeometry(0.8, 0.32, 0.84), MAT_TINTED_GLASS, disposables, 0, -0.38, 0);
        addPart(cab, createBeveledChassisGeometry(0.92, 0.08, 0.94, 0.02), rimGlowMat, disposables, 0, -0.78, 0);
        wheel.add(cab);
        gondolas.push(cab);
      }

      customUpdate = (time, dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        const rotSpd = 0.14 + cs.movementSpeed * 0.18;
        wheel.rotation.z += dt * rotSpd;
        // Keep passenger gondolas upright
        for (const cab of gondolas) {
          cab.rotation.z = -wheel.rotation.z + Math.sin(time * 1.4) * 0.04;
        }
        rimGlowMat.emissive.copy(primary);
        rimGlowMat.emissiveIntensity = on ? (1.35 + audio.bass * 0.85) * dimmer : 0.18;
        spokeGlowMat.emissive.copy(secondary);
        spokeGlowMat.emissiveIntensity = on ? (1.15 + audio.high * 0.95) * dimmer : 0.14;
        hubGlowMat.emissive.copy(primary).lerp(secondary, 0.5);
        hubGlowMat.emissiveIntensity = on ? (1.6 + audio.mid * 0.7) * dimmer : 0.16;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 11. SCENIC MEDUSA JELLYFISH (BIOLUMINESCENT FESTIVAL SCULPTURE)
    // ------------------------------------------------------------------------
    case 'scenic_medusa_jellyfish': {
      // Subtle weighted dark column support for grounded floor stand
      addPart(root, new THREE.CylinderGeometry(0.75, 0.92, 0.18, 16), SHARED_STEEL_MAT, disposables, 0, 0.09, 0);
      addPart(root, new THREE.CylinderGeometry(0.08, 0.1, 3.6, 10), SHARED_DARK_MAT, disposables, 0, 1.9, 0);

      const bellMat = new THREE.MeshStandardMaterial({
        color: 0x1e1b4b,
        emissive: 0x00e5ff,
        emissiveIntensity: 0.75,
        roughness: 0.18,
        metalness: 0.15,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      const coreMat = makeGlowMat(0xe879f9, disposables);
      const tentMat = makeGlowMat(0x38bdf8, disposables);
      disposables.push(bellMat);

      const head = new THREE.Group();
      head.position.set(0, 3.85, 0);
      root.add(head);

      const domeGeo = new THREE.LatheGeometry([
        new THREE.Vector2(0.001, 1.56),
        new THREE.Vector2(0.85, 1.46),
        new THREE.Vector2(1.56, 1.05),
        new THREE.Vector2(2.05, 0.36),
        new THREE.Vector2(2.18, -0.15),
        new THREE.Vector2(1.94, -0.26),
      ], 28);
      addPart(head, domeGeo, bellMat, disposables);
      addPart(head, new THREE.TorusGeometry(2.08, 0.1, 10, 32), coreMat, disposables, 0, -0.18, 0, Math.PI / 2);
      addPart(head, new THREE.SphereGeometry(0.88, 16, 12), coreMat, disposables, 0, 0.25, 0);

      const tentacles: THREE.Mesh[] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = i % 2 === 0 ? 1.55 : 0.78;
        const h = i % 2 === 0 ? 3.1 : 2.55;
        const tentCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0),
          new THREE.Vector3(0.14, -h * 0.32, 0.08),
          new THREE.Vector3(-0.12, -h * 0.68, -0.06),
          new THREE.Vector3(0.08, -h, 0.04),
        ]);
        const tGeo = new THREE.TubeGeometry(tentCurve, 12, i % 2 === 0 ? 0.058 : 0.042, 6, false);
        const m = addPart(head, tGeo, i % 2 === 0 ? tentMat : coreMat, disposables, Math.cos(a) * r, -0.18, Math.sin(a) * r, 0, a, 0);
        tentacles.push(m);
      }

      customUpdate = (time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        const pulse = 1.0 + Math.sin(time * 2.1) * 0.06 + audio.bass * 0.08;
        head.scale.set(pulse, 1 / Math.sqrt(pulse), pulse);
        head.position.y = 3.85 + Math.sin(time * 1.6) * 0.18;
        for (let i = 0; i < tentacles.length; i++) {
          tentacles[i].rotation.x = Math.sin(time * 2.2 + i * 0.7) * 0.16;
          tentacles[i].rotation.z = Math.cos(time * 1.9 + i * 0.5) * 0.16;
        }
        bellMat.emissive.copy(primary);
        bellMat.emissiveIntensity = on ? (0.85 + audio.mid * 0.6) * dimmer : 0.14;
        coreMat.emissive.copy(secondary);
        coreMat.emissiveIntensity = on ? (1.7 + audio.bass * 0.9) * dimmer : 0.15;
        tentMat.emissive.copy(primary).lerp(secondary, 0.35);
        tentMat.emissiveIntensity = on ? (1.2 + audio.high * 0.7) * dimmer : 0.12;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 12. SCENIC GEODESIC DOME (TRIANGULATED PAVILION + NEON RIB CAGE)
    // ------------------------------------------------------------------------
    case 'scenic_geodesic_dome': {
      const r = 3.1;
      addPart(root, new THREE.CylinderGeometry(r + 0.1, r + 0.14, 0.2, 24), SHARED_STAGE_DECK_MAT, disposables, 0, 0.1, 0);
      addPart(root, new THREE.TorusGeometry(r, 0.09, 8, 30), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0.22, 0, Math.PI / 2);

      // Clipped geodesic hemisphere shell + crisp wireframe edges
      const ico = new THREE.IcosahedronGeometry(r, 1);
      const posAttr = ico.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        if (posAttr.getY(i) < 0) posAttr.setY(i, 0);
      }
      ico.computeVertexNormals();
      addPart(root, ico, MAT_TINTED_GLASS, disposables, 0, 0.2, 0);

      const edges = new THREE.EdgesGeometry(ico, 1);
      const edgeMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.95 });
      const lines = new THREE.LineSegments(edges, edgeMat);
      lines.position.set(0, 0.21, 0);
      lines.scale.setScalar(1.012);
      root.add(lines);
      disposables.push(edges, edgeMat);

      const innerRingMat = makeGlowMat(0x00f0ff, disposables);
      addPart(root, new THREE.TorusGeometry(r * 0.72, 0.055, 8, 28), innerRingMat, disposables, 0, 2.05, 0, Math.PI / 2);
      addPart(root, new THREE.TorusGeometry(r * 0.36, 0.05, 8, 24), innerRingMat, disposables, 0, 3.05, 0, Math.PI / 2);
      addPart(root, new THREE.OctahedronGeometry(0.42, 0), innerRingMat, disposables, 0, 1.9, 0);

      customUpdate = (_time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        edgeMat.color.copy(on ? primary : _tmpCol.setHex(0x64748b));
        innerRingMat.emissive.copy(secondary);
        innerRingMat.emissiveIntensity = on ? (1.45 + audio.bass * 0.95) * dimmer : 0.14;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 13. SCENIC ASTRONAUT HELMET (FESTIVAL MONUMENT — ZERO SKULLS!)
    // ------------------------------------------------------------------------
    case 'scenic_astronaut_helmet': {
      // Heavy pedestal + anodized docking neck ring
      addPart(root, new THREE.CylinderGeometry(1.68, 1.82, 0.36, 24), SHARED_BODY_MAT, disposables, 0, 0.18, 0);
      addPart(root, new THREE.TorusGeometry(1.42, 0.18, 12, 28), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, 0.56, 0, Math.PI / 2);
      for (let b = 0; b < 12; b++) {
        const a = (b / 12) * Math.PI * 2;
        addPart(root, new THREE.CylinderGeometry(0.06, 0.06, 0.12, 8), MAT_CHROME, disposables, Math.cos(a) * 1.48, 0.68, Math.sin(a) * 1.48);
      }
      // Matte-ceramic outer sculpted helmet shell
      const shellGeo = new THREE.SphereGeometry(1.78, 28, 22);
      shellGeo.scale(1.0, 1.06, 0.98);
      addPart(root, shellGeo, MAT_CERAMIC_WHITE, disposables, 0, 2.38, -0.05);
      // Curved top brow sun-shield ridge & beveled chin breathing respirator grille
      addPart(root, createBeveledChassisGeometry(2.2, 0.28, 0.52, 0.04), SHARED_BODY_MAT, disposables, 0, 3.55, 1.12, 0.35);
      addPart(root, createBeveledChassisGeometry(1.05, 0.32, 0.42, 0.036), SHARED_STEEL_MAT, disposables, 0, 1.08, 1.38, -0.22);
      for (let rx = -2; rx <= 2; rx++) {
        addPart(root, new THREE.BoxGeometry(0.06, 0.22, 0.06), SHARED_DARK_MAT, disposables, rx * 0.16, 1.08, 1.57, -0.22);
      }
      // Panoramic mirror gold visor dome + sculpted bezel trim
      const visorGeo = new THREE.SphereGeometry(1.66, 30, 22, -Math.PI * 0.36, Math.PI * 0.72, Math.PI * 0.22, Math.PI * 0.52);
      addPart(root, visorGeo, MAT_GOLD_VISOR, disposables, 0, 2.38, 0.22, 0, Math.PI / 2);
      addPart(root, new THREE.TorusGeometry(1.52, 0.075, 8, 28), SHARED_STEEL_MAT, disposables, 0, 2.38, 0.56);
      // Twin ear comm pods + antenna
      for (const side of [-1, 1]) {
        addPart(root, new THREE.CylinderGeometry(0.46, 0.52, 0.36, 18), SHARED_STEEL_MAT, disposables, side * 1.78, 2.28, -0.05, 0, 0, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.28, 0.28, 0.42, 16), SHARED_BODY_MAT, disposables, side * 1.82, 2.28, -0.05, 0, 0, Math.PI / 2);
      }
      addPart(root, new THREE.CylinderGeometry(0.03, 0.045, 1.1, 8), MAT_CHROME, disposables, 1.88, 3.15, -0.15);

      const hudMat = makeGlowMat(0x00f0ff, disposables);
      const lampMat = makeGlowMat(0xffffff, disposables);
      addPart(root, new THREE.TorusGeometry(1.44, 0.045, 8, 28), hudMat, disposables, 0, 0.72, 0, Math.PI / 2);
      addPart(root, new THREE.BoxGeometry(1.4, 0.06, 0.06), hudMat, disposables, 0, 3.45, 1.38);
      addPart(root, new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), lampMat, disposables, -1.62, 2.86, 0.78, Math.PI / 2);
      addPart(root, new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), lampMat, disposables, 1.62, 2.86, 0.78, Math.PI / 2);

      customUpdate = (_time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        hudMat.emissive.copy(primary);
        hudMat.emissiveIntensity = on ? (1.75 + audio.bass * 0.9) * dimmer : 0.18;
        lampMat.emissive.setHex(0xfff9eb).lerp(secondary, 0.2);
        lampMat.emissiveIntensity = on ? (2.2 + audio.high * 0.8) * dimmer : 0.15;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 14. SCENIC NEON BUTTERFLY (ARTICULATED FLAPPING STAINED-GLASS WINGS)
    // ------------------------------------------------------------------------
    case 'scenic_neon_butterfly': {
      // Pedestal + curved mounting stem
      addPart(root, new THREE.CylinderGeometry(0.85, 1.0, 0.22, 16), SHARED_STEEL_MAT, disposables, 0, 0.11, 0);
      addPart(root, new THREE.CylinderGeometry(0.08, 0.12, 1.8, 10), SHARED_BODY_MAT, disposables, 0, 1.05, -0.18);

      const wingPrimaryMat = makeGlowMat(0x00f0ff, disposables);
      const wingAccentMat = makeGlowMat(0xff2a85, disposables);
      const glassWingMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.62,
        roughness: 0.16,
        metalness: 0.35,
        transparent: true,
        opacity: 0.84,
        side: THREE.DoubleSide,
      });
      disposables.push(glassWingMat);

      // Thorax & head
      const bodyGrp = new THREE.Group();
      bodyGrp.position.set(0, 2.35, 0);
      root.add(bodyGrp);
      addPart(bodyGrp, new THREE.CapsuleGeometry(0.22, 1.45, 10, 14), MAT_BRUSHED_GOLD, disposables, 0, -0.05, 0);
      addPart(bodyGrp, new THREE.SphereGeometry(0.26, 14, 12), MAT_CHROME, disposables, 0, 0.92, 0.05);
      // Curved butterfly antennae with clubbed tips
      const antCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.04, 1.08, 0.05),
        new THREE.Vector3(0.18, 1.44, 0.14),
        new THREE.Vector3(0.36, 1.72, 0.24),
      ]);
      const antTubeGeo = new THREE.TubeGeometry(antCurve, 10, 0.022, 6, false);
      disposables.push(antTubeGeo);
      for (const sx of [-1, 1] as const) {
        const ant = addPart(bodyGrp, antTubeGeo, MAT_BRUSHED_GOLD, disposables);
        if (sx < 0) ant.scale.x = -1;
        addPart(bodyGrp, new THREE.SphereGeometry(0.045, 8, 6), wingPrimaryMat, disposables, sx * 0.36, 1.72, 0.24);
      }

      // Helper to create custom sculpted ExtrudeGeometry butterfly wings with beveled stained-glass volume
      const upperShape = new THREE.Shape();
      upperShape.moveTo(0, 0.1);
      upperShape.bezierCurveTo(1.2, 2.2, 3.1, 2.3, 3.3, 0.95);
      upperShape.bezierCurveTo(3.35, 0.1, 2.1, -0.25, 0, -0.15);
      const lowerShape = new THREE.Shape();
      lowerShape.moveTo(0, -0.1);
      lowerShape.bezierCurveTo(1.9, -0.2, 2.65, -1.1, 2.05, -1.95);
      lowerShape.bezierCurveTo(1.3, -2.35, 0.35, -1.45, 0, -0.75);

      const leftWing = new THREE.Group();
      const rightWing = new THREE.Group();
      bodyGrp.add(leftWing, rightWing);

      for (const side of [-1, 1]) {
        const wg = side === 1 ? rightWing : leftWing;
        const uGeo = new THREE.ExtrudeGeometry(upperShape, {
          depth: 0.045,
          bevelEnabled: true,
          bevelThickness: 0.015,
          bevelSize: 0.015,
          bevelSegments: 2,
          curveSegments: 16,
        });
        uGeo.translate(0, 0, -0.022);
        const lGeo = new THREE.ExtrudeGeometry(lowerShape, {
          depth: 0.04,
          bevelEnabled: true,
          bevelThickness: 0.014,
          bevelSize: 0.014,
          bevelSegments: 2,
          curveSegments: 14,
        });
        lGeo.translate(0, 0, -0.02);
        if (side === -1) {
          uGeo.scale(-1, 1, 1);
          lGeo.scale(-1, 1, 1);
        }
        addPart(wg, uGeo, glassWingMat, disposables, side * 0.16, 0.2, 0);
        addPart(wg, lGeo, glassWingMat, disposables, side * 0.16, 0.1, -0.02);
        // Glowing outer wing vein edge strips
        const uEdge = new THREE.EdgesGeometry(uGeo, 18);
        const lEdge = new THREE.EdgesGeometry(lGeo, 18);
        const uLine = new THREE.LineSegments(uEdge, new THREE.LineBasicMaterial({ color: 0xffffff }));
        uLine.position.set(side * 0.16, 0.2, 0.01);
        const lLine = new THREE.LineSegments(lEdge, new THREE.LineBasicMaterial({ color: 0xffffff }));
        lLine.position.set(side * 0.16, 0.1, 0.01);
        wg.add(uLine, lLine);
        disposables.push(uEdge, lEdge, uLine.material as THREE.Material, lLine.material as THREE.Material);
        // Bright stained-glass wing eyespots
        addPart(wg, new THREE.TorusGeometry(0.42, 0.06, 8, 20), wingAccentMat, disposables, side * 2.1, 0.95, 0.04);
        addPart(wg, new THREE.CircleGeometry(0.24, 16), wingPrimaryMat, disposables, side * 2.1, 0.95, 0.05);
        addPart(wg, new THREE.TorusGeometry(0.28, 0.05, 8, 18), wingPrimaryMat, disposables, side * 1.45, -1.08, 0.04);
      }

      customUpdate = (time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        const flap = 0.24 + Math.sin(time * (1.8 + cs.movementSpeed * 1.6)) * 0.26 + audio.bass * 0.12;
        leftWing.rotation.y = flap;
        rightWing.rotation.y = -flap;
        wingPrimaryMat.emissive.copy(primary);
        wingPrimaryMat.emissiveIntensity = on ? (1.85 + audio.high * 0.8) * dimmer : 0.16;
        wingAccentMat.emissive.copy(secondary);
        wingAccentMat.emissiveIntensity = on ? (1.8 + audio.bass * 0.9) * dimmer : 0.16;
        glassWingMat.emissive.copy(primary).lerp(secondary, 0.45);
        glassWingMat.emissiveIntensity = on ? (0.72 + audio.mid * 0.5) * dimmer : 0.12;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 15. SCENIC LASER PYRAMID (DAFT-PUNK STEPPED GLASS/LED MONUMENT)
    // ------------------------------------------------------------------------
    case 'scenic_laser_pyramid': {
      // Stepped beveled structural steel plinth
      addPart(root, createBeveledChassisGeometry(6.2, 0.36, 6.2, 0.035), SHARED_STAGE_DECK_MAT, disposables, 0, 0.18, 0);
      addPart(root, createBeveledChassisGeometry(5.6, 0.32, 5.6, 0.03), SHARED_BODY_MAT, disposables, 0, 0.52, 0);

      // Obsidian 4-sided pyramid core + sculpted apex cap
      const pyrGeo = new THREE.ConeGeometry(3.85, 4.15, 4);
      pyrGeo.rotateY(Math.PI / 4);
      addPart(root, pyrGeo, MAT_OBSIDIAN_GLASS, disposables, 0, 2.75, 0);
      addPart(root, new THREE.OctahedronGeometry(0.24, 0), MAT_BRUSHED_GOLD, disposables, 0, 4.86, 0);

      const ribMat = makeGlowMat(0x00f0ff, disposables);
      const bandMats: THREE.MeshStandardMaterial[] = [];

      // 4 glowing diagonal corner edge ribs
      const halfBase = 2.72;
      for (let i = 0; i < 4; i++) {
        const sx = i === 0 || i === 3 ? -1 : 1;
        const sz = i < 2 ? -1 : 1;
        const p0 = new THREE.Vector3(sx * halfBase, 0.68, sz * halfBase);
        const p1 = new THREE.Vector3(0, 4.84, 0);
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const delta = p1.clone().sub(p0);
        const rib = addPart(root, new THREE.CylinderGeometry(0.055, 0.055, delta.length(), 8), ribMat, disposables, mid.x, mid.y, mid.z);
        rib.quaternion.setFromUnitVectors(_up, delta.normalize());
      }

      // 5 horizontal audio-reactive stepped neon rings
      for (let tier = 0; tier < 5; tier++) {
        const frac = (tier + 0.6) / 5.5;
        const y = 0.72 + frac * 4.05;
        const side = 5.42 * (1 - frac) + 0.08;
        const bm = makeGlowMat(0xff2a85, disposables);
        addPart(root, new THREE.BoxGeometry(side, 0.075, 0.08), bm, disposables, 0, y, side * 0.5);
        addPart(root, new THREE.BoxGeometry(side, 0.075, 0.08), bm, disposables, 0, y, -side * 0.5);
        addPart(root, new THREE.BoxGeometry(0.08, 0.075, side), bm, disposables, side * 0.5, y, 0);
        addPart(root, new THREE.BoxGeometry(0.08, 0.075, side), bm, disposables, -side * 0.5, y, 0);
        bandMats.push(bm);
      }

      customUpdate = (time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        ribMat.emissive.copy(primary);
        ribMat.emissiveIntensity = on ? (1.8 + audio.high * 0.85) * dimmer : 0.16;
        for (let t = 0; t < bandMats.length; t++) {
          const chase = Math.sin(time * 4.5 - t * 0.9) * 0.5 + 0.5;
          bandMats[t].emissive.copy(primary).lerp(secondary, t / (bandMats.length - 1));
          bandMats[t].emissiveIntensity = on ? (0.85 + chase * 1.15 + audio.bass * 0.9) * dimmer : 0.1;
        }
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 16. LED RIBBON WAVE (CURVED SINUSOIDAL VIDEO + SHADER SCREEN)
    // ------------------------------------------------------------------------
    case 'led_ribbon_wave': {
      const segsX = 36;
      const segsY = 6;
      const spanW = 7.4;
      const spanH = 2.45;
      const baseY = 0.32;
      const waveAmp = 0.62;

      const buildWaveGeo = (zOff: number, flipNormal: boolean) => {
        const g = new THREE.PlaneGeometry(spanW, spanH, segsX, segsY);
        const pa = g.getAttribute('position');
        for (let i = 0; i < pa.count; i++) {
          const x = pa.getX(i);
          const u = x / spanW; // -0.5 .. 0.5
          const z = Math.sin(u * Math.PI * 2) * waveAmp + zOff;
          pa.setZ(i, z);
        }
        if (flipNormal) {
          g.scale(-1, 1, 1);
          const idx = g.getIndex();
          if (idx) {
            for (let i = 0; i < idx.count; i += 3) {
              const b = idx.getX(i + 1);
              idx.setX(i + 1, idx.getX(i + 2));
              idx.setX(i + 2, b);
            }
            idx.needsUpdate = true;
          }
        }
        g.computeVertexNormals();
        return g;
      };

      const ledMat = createLedWallShaderMaterial();
      ledMat.uniforms.uAspect.value = spanW / spanH;
      const frontGeo = buildWaveGeo(0.08, false);
      const backGeo = buildWaveGeo(-0.08, false);
      addPart(root, frontGeo, ledMat, disposables, 0, baseY + spanH * 0.5, 0);
      addPart(root, backGeo, SHARED_DARK_MAT, disposables, 0, baseY + spanH * 0.5, 0);
      disposables.push(ledMat);

      // Vertical aluminum structural back spine struts + floor ballast pads
      for (let s = 0; s < 5; s++) {
        const u = s / 4 - 0.5;
        const x = u * (spanW - 0.4);
        const z = Math.sin(u * Math.PI * 2) * waveAmp - 0.16;
        addPart(root, new THREE.BoxGeometry(0.14, spanH + 0.28, 0.14), SHARED_ALUMINUM_TRUSS_MAT, disposables, x, (spanH + 0.28) * 0.5, z);
        addPart(root, new THREE.BoxGeometry(0.46, 0.1, 0.92), SHARED_STEEL_MAT, disposables, x, 0.05, z);
      }

      customUpdate = (time, _dt, cs, audio, primary, secondary, _idx, _tot, ledTex, useLedMedia) => {
        const { on, dimmer } = isGroupLit(data, cs, 'ledWall');
        const ledPal = cs.ledColorPalette ?? 'original';
        const bank = LED_COLOR_BANKS[ledPal];
        ledMat.uniforms.uTime.value = time;
        ledMat.uniforms.uPower.value = on ? 1.0 : 0.0;
        ledMat.uniforms.uDimmer.value = dimmer;
        ledMat.uniforms.uBass.value = audio.bass;
        ledMat.uniforms.uMid.value = audio.mid;
        ledMat.uniforms.uHigh.value = audio.high;
        if (bank) {
          ledMat.uniforms.uColorA.value.set(bank.primary);
          ledMat.uniforms.uColorB.value.set(bank.secondary);
        } else {
          ledMat.uniforms.uColorA.value.copy(primary);
          ledMat.uniforms.uColorB.value.copy(secondary);
        }
        const hasMedia = Boolean(useLedMedia && ledTex);
        const isLiveStream = Boolean(ledTex?.userData?.isLiveVjStream);
        ledMat.uniforms.uHasMedia.value = hasMedia ? 1.0 : 0.0;
        ledMat.uniforms.uIsLiveStream.value = isLiveStream ? 1.0 : 0.0;
        ledMat.uniforms.uMediaTex.value = hasMedia ? ledTex : null;
        ledMat.uniforms.uTintStrength.value = hasMedia
          ? isLiveStream || ledPal === 'original'
            ? 0.0
            : bank?.tintStrength ?? 0.28
          : 0.0;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 17. AUDIO CARDIOID SUB STACK (3× KS28 TOURING SUBS, MIDDLE REVERSED)
    // ------------------------------------------------------------------------
    case 'audio_cardioid_sub_stack': {
      // Touring dolly board with 4 bright orange polyurethane casters & galvanized forks
      addPart(root, createBeveledChassisGeometry(1.42, 0.034, 1.16, 0.008), SHARED_DARK_MAT, disposables, 0, 0.085, 0);
      for (const sx of [-0.56, 0.56]) {
        for (const sz of [-0.44, 0.44]) {
          addPart(root, new THREE.CylinderGeometry(0.036, 0.036, 0.032, 12), SHARED_ORANGE_CASTER_MAT, disposables, sx, 0.036, sz, 0, 0, Math.PI / 2);
          addPart(root, new THREE.BoxGeometry(0.048, 0.042, 0.05), SHARED_STEEL_MAT, disposables, sx, 0.056, sz);
        }
      }
      const subCabGeo = createBeveledChassisGeometry(1.36, 0.68, 1.08, 0.022);
      disposables.push(subCabGeo);
      for (let i = 0; i < 3; i++) {
        const cy = 0.44 + i * 0.72;
        const isReversed = i === 1;
        addPart(root, subCabGeo, SHARED_POLYUREA_MAT, disposables, 0, cy, 0);
        // Grille front (or reversed rear amp plate facing audience in cardioid mode!)
        addPart(root, new THREE.BoxGeometry(1.26, 0.58, 0.04), SHARED_HEX_GRILLE_MAT, disposables, 0, cy, isReversed ? -0.545 : 0.545);
        // Amp / SpeakON recessed panel + copper jumper loop on opposite side
        attachRearNeutrikPanel(root, 0.36, cy, isReversed ? 0.542 : -0.542, disposables, 0.85);
        // Recessed side carry handles
        attachTouringSideHandles(root, 0.68, cy, 0);
        addPart(root, new THREE.BoxGeometry(0.05, 0.05, 0.03), SHARED_SPEAKER_LED_MAT, disposables, 0.56, cy + 0.22, 0.555);
      }
      addPart(root, new THREE.BoxGeometry(1.38, 0.04, 1.1), MAT_HAZARD_YELLOW, disposables, 0, 2.22, 0);
      break;
    }

    // ------------------------------------------------------------------------
    // 18. AUDIO CDJ TABLE PRO (4× CDJ-3000 + DJM-V10 MIXER + LIVE TOUCH SCREENS)
    // ------------------------------------------------------------------------
    case 'audio_cdj_table_pro': {
      // Touring aluminum riser desk + dark acrylic front fascia + ball corners + Neutrik rear patch
      addPart(root, new THREE.BoxGeometry(2.76, 0.92, 0.98), SHARED_POWDER_COAT_MAT, disposables, 0, 0.46, 0);
      addPart(root, new THREE.BoxGeometry(2.8, 0.07, 1.06), SHARED_STAGE_DECK_MAT, disposables, 0, 0.95, 0);
      addPart(root, new THREE.BoxGeometry(2.62, 0.72, 0.04), MAT_OBSIDIAN_GLASS, disposables, 0, 0.46, 0.495);
      for (const bx of [-1.375, 1.375]) {
        for (const bz of [-0.485, 0.485]) {
          addPart(root, new THREE.BoxGeometry(0.036, 0.9, 0.036), SHARED_BRUSHED_ALU_MAT, disposables, bx, 0.46, bz);
          for (const by of [0.034, 0.91]) {
            addPart(root, new THREE.SphereGeometry(0.034, 8, 6), SHARED_BRUSHED_ALU_MAT, disposables, bx, by, bz);
          }
        }
      }
      attachTouringSideHandles(root, 1.38, 0.5, 0);
      attachRearNeutrikPanel(root, 0.56, 0.46, -0.492, disposables, 1.1);

      const fasciaMat = makeGlowMat(0x00f0ff, disposables);
      const jogMat = makeGlowMat(0x38bdf8, disposables);
      const vuMat = makeGlowMat(0x22c55e, disposables);
      addPart(root, new THREE.BoxGeometry(2.58, 0.05, 0.04), fasciaMat, disposables, 0, 0.85, 0.51);
      addPart(root, new THREE.BoxGeometry(2.58, 0.05, 0.04), fasciaMat, disposables, 0, 0.09, 0.51);

      const cdjTex = createCdj3000ScreenTexture();
      const cdjScreenMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: cdjTex,
        emissiveMap: cdjTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.95,
        roughness: 0.14,
      });
      const djmTex = createDjmA9ScreenTexture();
      const djmScreenMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: djmTex,
        emissiveMap: djmTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.95,
        roughness: 0.14,
      });
      disposables.push(cdjTex, cdjScreenMat, djmTex, djmScreenMat);

      // 4× CDJ-3000 decks with live RGB waveform displays
      const deckXs = [-1.06, -0.62, 0.62, 1.06];
      const jogs: THREE.Mesh[] = [];
      for (const dx of deckXs) {
        addPart(root, createBeveledChassisGeometry(0.36, 0.08, 0.46, 0.008), SHARED_ANODIZED_BLACK_MAT, disposables, dx, 1.02, 0.06);
        // Glowing jog wheel ring
        const jRing = addPart(root, new THREE.TorusGeometry(0.115, 0.015, 8, 20), jogMat, disposables, dx, 1.07, 0.14, Math.PI / 2);
        addPart(root, new THREE.CylinderGeometry(0.1, 0.1, 0.025, 16), SHARED_BRUSHED_ALU_MAT, disposables, dx, 1.07, 0.14);
        // Tilted color touch waveform display
        addPart(root, new THREE.BoxGeometry(0.28, 0.14, 0.025), SHARED_POWDER_COAT_MAT, disposables, dx, 1.12, -0.1, -0.42);
        addPart(root, new THREE.PlaneGeometry(0.25, 0.115), cdjScreenMat, disposables, dx, 1.126, -0.085, -0.42);
        jogs.push(jRing);
      }

      // Central DJM-V10 6-channel club mixer with Beat FX screen & 4-band rotary EQ pots
      addPart(root, createBeveledChassisGeometry(0.68, 0.09, 0.48, 0.008), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 1.025, 0.06);
      addPart(root, new THREE.PlaneGeometry(0.18, 0.1), djmScreenMat, disposables, 0.2, 1.074, -0.08, -Math.PI / 2, 0, 0);
      const eqKnobGeo = new THREE.CylinderGeometry(0.011, 0.013, 0.022, 8);
      disposables.push(eqKnobGeo);
      for (let ch = 0; ch < 6; ch++) {
        const fx = -0.22 + ch * 0.088;
        addPart(root, new THREE.BoxGeometry(0.025, 0.03, 0.14), SHARED_BRUSHED_ALU_MAT, disposables, fx, 1.08, 0.18);
        addPart(root, new THREE.BoxGeometry(0.02, 0.02, 0.1), vuMat, disposables, fx, 1.08, -0.02);
        for (let kn = 0; kn < 4; kn++) {
          addPart(root, eqKnobGeo, kn === 3 ? SHARED_BRASS_MAT : SHARED_STEEL_MAT, disposables, fx, 1.08, -0.14 + kn * 0.048);
        }
      }

      customUpdate = (_time, dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        for (const j of jogs) j.rotation.z += dt * 1.6;
        cdjScreenMat.emissiveIntensity = on ? 1.15 : 0.22;
        djmScreenMat.emissiveIntensity = on ? 1.15 : 0.22;
        fasciaMat.emissive.copy(primary);
        fasciaMat.emissiveIntensity = on ? (1.6 + audio.bass * 0.9) * dimmer : 0.12;
        jogMat.emissive.copy(secondary);
        jogMat.emissiveIntensity = on ? 1.45 * dimmer : 0.15;
        vuMat.emissive.setHex(audio.bass > 0.65 ? 0xef4444 : 0x22c55e);
        vuMat.emissiveIntensity = on ? (0.9 + audio.mid * 1.4) * dimmer : 0.08;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 19. AUDIO DRUM KIT PRO (TWIN-KICK ARENA KIT ON RISER)
    // ------------------------------------------------------------------------
    case 'audio_drum_kit_pro': {
      // Carpeted touring drum riser
      addPart(root, createBeveledChassisGeometry(2.78, 0.24, 2.08, 0.022), SHARED_STAGE_DECK_MAT, disposables, 0, 0.12, 0);
      addPart(root, new THREE.BoxGeometry(2.68, 0.04, 1.98), MAT_CARPET, disposables, 0, 0.26, 0);
      const kickGlowMat = makeGlowMat(0x00f0ff, disposables);
      // Twin 22" kick drums with chrome tension hoops & pedals
      for (const kx of [-0.46, 0.46]) {
        addPart(root, new THREE.CylinderGeometry(0.36, 0.36, 0.56, 22), MAT_DRUM_SHELL, disposables, kx, 0.64, 0.14, Math.PI / 2);
        addPart(root, new THREE.TorusGeometry(0.36, 0.022, 6, 22), MAT_CHROME, disposables, kx, 0.64, 0.42);
        addPart(root, new THREE.TorusGeometry(0.36, 0.022, 6, 22), MAT_CHROME, disposables, kx, 0.64, -0.14);
        addPart(root, new THREE.CircleGeometry(0.34, 22), MAT_DRUM_HEAD, disposables, kx, 0.64, 0.425);
        addPart(root, new THREE.TorusGeometry(0.35, 0.025, 8, 22), kickGlowMat, disposables, kx, 0.64, 0.428);
        addPart(root, new THREE.BoxGeometry(0.11, 0.03, 0.28), SHARED_BRUSHED_ALU_MAT, disposables, kx, 0.29, -0.26, -0.22);
      }
      // Rack toms + snare (with chrome stand & hoops) + floor tom
      addPart(root, new THREE.CylinderGeometry(0.18, 0.18, 0.24, 16), MAT_DRUM_SHELL, disposables, -0.24, 1.12, 0.08, 0.38);
      addPart(root, new THREE.TorusGeometry(0.18, 0.015, 6, 16), MAT_CHROME, disposables, -0.24, 1.21, 0.12, Math.PI / 2 + 0.38);
      addPart(root, new THREE.CylinderGeometry(0.2, 0.2, 0.26, 16), MAT_DRUM_SHELL, disposables, 0.24, 1.12, 0.08, 0.38);
      addPart(root, new THREE.TorusGeometry(0.2, 0.015, 6, 16), MAT_CHROME, disposables, 0.24, 1.22, 0.12, Math.PI / 2 + 0.38);
      addPart(root, new THREE.CylinderGeometry(0.21, 0.21, 0.16, 16), MAT_CHROME, disposables, -0.32, 0.86, -0.32);
      addPart(root, new THREE.CylinderGeometry(0.02, 0.025, 0.56, 8), MAT_CHROME, disposables, -0.32, 0.54, -0.32);
      addPart(root, new THREE.CylinderGeometry(0.26, 0.26, 0.44, 16), MAT_DRUM_SHELL, disposables, 0.78, 0.68, -0.26);
      addPart(root, new THREE.TorusGeometry(0.26, 0.016, 6, 16), MAT_CHROME, disposables, 0.78, 0.9, -0.26, Math.PI / 2);
      // Drum throne
      addPart(root, new THREE.CylinderGeometry(0.03, 0.04, 0.54, 8), MAT_CHROME, disposables, 0, 0.54, -0.68);
      addPart(root, new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), MAT_LOUNGE_LEATHER, disposables, 0, 0.82, -0.68);
      // 4 chrome cymbal stands + spun brass crash/ride/hi-hat cymbals
      const cymPos: Array<[number, number, number, number]> = [
        [-0.92, 1.38, -0.1, 0.24],
        [-0.78, 1.56, 0.35, 0.3],
        [0.82, 1.58, 0.32, 0.32],
        [1.04, 1.32, -0.08, 0.36],
      ];
      for (const [cx, cy, cz, cr] of cymPos) {
        addPart(root, new THREE.CylinderGeometry(0.018, 0.022, cy - 0.26, 6), MAT_CHROME, disposables, cx, 0.26 + (cy - 0.26) * 0.5, cz);
        addPart(root, new THREE.CylinderGeometry(cr, cr * 1.03, 0.018, 20), MAT_BRUSHED_GOLD, disposables, cx, cy, cz, 0.18);
      }

      customUpdate = (_time, _dt, cs, audio, primary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        kickGlowMat.emissive.copy(primary);
        kickGlowMat.emissiveIntensity = on ? (0.95 + audio.bass * 1.8) * dimmer : 0.12;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 20. AUDIO SYNTH RIG (3-TIER MODULAR KEYBOARD WORKSTATION)
    // ------------------------------------------------------------------------
    case 'audio_synth_rig': {
      // Aluminum A-frame stand
      for (const sx of [-0.92, 0.92]) {
        addPart(root, new THREE.BoxGeometry(0.08, 0.08, 0.96), SHARED_BRUSHED_ALU_MAT, disposables, sx, 0.04, 0);
        addPart(root, new THREE.CylinderGeometry(0.032, 0.036, 1.48, 8), SHARED_BRUSHED_ALU_MAT, disposables, sx, 0.76, -0.08, 0.18);
      }
      addPart(root, new THREE.CylinderGeometry(0.03, 0.03, 1.88, 8), SHARED_BRUSHED_ALU_MAT, disposables, 0, 0.82, 0.02, 0, 0, Math.PI / 2);
      addPart(root, new THREE.CylinderGeometry(0.03, 0.03, 1.88, 8), SHARED_BRUSHED_ALU_MAT, disposables, 0, 1.16, -0.14, 0, 0, Math.PI / 2);

      // Tier 1: 88-key stage piano with sharp black keys & Neutrik rear I/O
      addPart(root, createBeveledChassisGeometry(1.92, 0.11, 0.44, 0.01), SHARED_POWDER_COAT_MAT, disposables, 0, 0.88, 0.14, 0.08);
      addPart(root, new THREE.BoxGeometry(1.76, 0.03, 0.2), MAT_CERAMIC_WHITE, disposables, 0, 0.94, 0.24, 0.08);
      for (let k = -10; k <= 10; k++) {
        if (((k + 20) % 7) === 2 || ((k + 20) % 7) === 6) continue;
        addPart(root, new THREE.BoxGeometry(0.026, 0.026, 0.1), SHARED_DARK_MAT, disposables, k * 0.08, 0.955, 0.19, 0.08);
      }
      // Tier 2: Analog poly-synth with brushed faceplate & rotary filter pots
      addPart(root, createBeveledChassisGeometry(1.56, 0.1, 0.38, 0.008), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 1.2, -0.06, 0.24);
      addPart(root, new THREE.BoxGeometry(1.32, 0.03, 0.15), MAT_CERAMIC_WHITE, disposables, 0, 1.25, 0.04, 0.24);
      for (let p = -5; p <= 5; p++) {
        addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.022, 10), SHARED_BRUSHED_ALU_MAT, disposables, p * 0.11, 1.26, -0.12);
      }
      // Tier 3: Tilted Eurorack modular patchbay with live OLED sequencer readout
      const patchMat = makeGlowMat(0xf59e0b, disposables);
      const synthTex = createControlConsoleUiTexture('pangolin_beyond');
      const synthScrMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: synthTex,
        emissiveMap: synthTex,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.9,
        roughness: 0.16,
      });
      disposables.push(synthTex, synthScrMat);
      addPart(root, new THREE.BoxGeometry(1.24, 0.26, 0.16), MAT_TIMBER_SKID, disposables, 0, 1.44, -0.28, -0.35);
      addPart(root, new THREE.BoxGeometry(1.14, 0.2, 0.04), SHARED_BRUSHED_ALU_MAT, disposables, 0, 1.44, -0.2, -0.35);
      addPart(root, new THREE.PlaneGeometry(0.32, 0.15), synthScrMat, disposables, -0.36, 1.44, -0.174, -0.35);
      addPart(root, new THREE.BoxGeometry(0.62, 0.06, 0.02), patchMat, disposables, 0.2, 1.46, -0.175, -0.35);

      customUpdate = (_time, _dt, cs, audio, primary, secondary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        synthScrMat.emissiveIntensity = on ? 1.05 : 0.22;
        patchMat.emissive.copy(primary).lerp(secondary, audio.high);
        patchMat.emissiveIntensity = on ? (1.2 + audio.mid * 1.4) * dimmer : 0.14;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 21. AUDIO DELAY TOWER (STADIUM PA MAST + CONCRETE BALLAST + 6-BOX CRIMSON J-ARRAY)
    // ------------------------------------------------------------------------
    case 'audio_delay_tower': {
      // Galvanized steel outrigger baseplate + twin precast concrete ballast counterweights
      addPart(root, createBeveledChassisGeometry(2.38, 0.08, 2.38, 0.014), SHARED_STEEL_MAT, disposables, 0, 0.04, 0);
      for (const bz of [-0.66, 0.66]) {
        addPart(root, createBeveledChassisGeometry(2.14, 0.3, 0.84, 0.022), SHARED_CONCRETE_MAT, disposables, 0, 0.23, bz);
        for (const sx of [-0.88, 0.88]) {
          addPart(root, new THREE.TorusGeometry(0.042, 0.012, 6, 12), SHARED_STEEL_MAT, disposables, sx, 0.41, bz);
        }
      }
      addPart(root, new THREE.BoxGeometry(2.4, 0.05, 2.4), MAT_HAZARD_YELLOW, disposables, 0, 0.4, 0);
      // Vertical 4-chord box truss mast + diagonal web bracing + Stage Lab gusset collars
      for (const cx of [-0.36, 0.36]) {
        for (const cz of [-0.36, 0.36]) {
          addPart(root, new THREE.CylinderGeometry(0.042, 0.042, 6.95, 8), SHARED_ALUMINUM_TRUSS_MAT, disposables, cx, 3.88, cz);
          addPart(root, new THREE.CylinderGeometry(0.013, 0.013, 0.14, 6), SHARED_BRASS_MAT, disposables, cx, 0.54, cz, 0, 0, Math.PI / 2);
        }
      }
      for (let b = 0; b < 9; b++) {
        const by = 0.8 + b * 0.78;
        addPart(root, new THREE.BoxGeometry(0.76, 0.04, 0.04), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, by, 0.36);
        addPart(root, new THREE.BoxGeometry(0.76, 0.04, 0.04), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, by, -0.36);
        addPart(root, new THREE.BoxGeometry(0.04, 0.04, 0.76), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0.36, by, 0);
        addPart(root, new THREE.BoxGeometry(0.04, 0.04, 0.76), SHARED_ALUMINUM_TRUSS_MAT, disposables, -0.36, by, 0);
        if (b === 0 || b === 4 || b === 8) {
          for (const gz of [-0.37, 0.37]) {
            addPart(root, new THREE.BoxGeometry(0.18, 0.18, 0.024), SHARED_STEEL_MAT, disposables, 0, by, gz, 0, 0, Math.PI / 4);
            addPart(root, new THREE.CylinderGeometry(0.045, 0.045, 0.03, 10), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, by, gz, Math.PI / 2, 0, 0);
          }
        }
        if (b < 8) {
          addPart(root, new THREE.BoxGeometry(0.026, 0.96, 0.026), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, by + 0.39, 0.36, 0, 0, b % 2 === 0 ? 0.65 : -0.65);
          addPart(root, new THREE.BoxGeometry(0.026, 0.96, 0.026), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, by + 0.39, -0.36, 0, 0, b % 2 === 0 ? -0.65 : 0.65);
        }
      }
      // Top cantilever fly-bar + brass shackle pin
      addPart(root, createBeveledChassisGeometry(1.18, 0.2, 1.9, 0.02), SHARED_STEEL_MAT, disposables, 0, 7.36, 0.42);
      addPart(root, new THREE.CylinderGeometry(0.016, 0.016, 0.28, 8), SHARED_BRASS_MAT, disposables, 0, 7.26, 0.92, 0, 0, Math.PI / 2);
      // 6-box crimson Stage Lab J-curved line array hang facing +Z with copper daisy-chain jumper loop
      const paCabGeo = createBeveledChassisGeometry(1.12, 0.31, 0.56, 0.02);
      disposables.push(paCabGeo);
      const jumperPts: THREE.Vector3[] = [];
      for (let k = 0; k < 6; k++) {
        const tilt = k * 0.085;
        const py = 6.92 - k * 0.36;
        const pz = 0.92 - k * k * 0.022;
        addPart(root, paCabGeo, SHARED_TOURING_RED_MAT, disposables, 0, py, pz, tilt);
        addPart(root, new THREE.BoxGeometry(1.04, 0.25, 0.03), SHARED_HEX_GRILLE_MAT, disposables, 0, py, pz + 0.285, tilt);
        addPart(root, new THREE.BoxGeometry(0.24, 0.16, 0.03), SHARED_ANODIZED_BLACK_MAT, disposables, 0, py, pz - 0.275, tilt);
        jumperPts.push(new THREE.Vector3(k % 2 === 0 ? -0.05 : 0.05, py, pz - 0.31));
      }
      const delayCableCurve = new THREE.CatmullRomCurve3(jumperPts);
      addPart(root, new THREE.TubeGeometry(delayCableCurve, 20, 0.015, 7, false), SHARED_COPPER_CABLE_MAT, disposables);
      const beaconMat = makeGlowMat(0xef4444, disposables);
      addPart(root, new THREE.SphereGeometry(0.09, 10, 8), beaconMat, disposables, 0, 7.56, 0);
      customUpdate = (time, _dt, cs) => {
        beaconMat.emissiveIntensity = cs.masterPower ? (Math.sin(time * 4.5) > 0.2 ? 2.4 : 0.25) : 0.05;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 22. RIG VIP SKYBOX (TWO-TIER HOSPITALITY DECK + TINTED GLASS RAIL)
    // ------------------------------------------------------------------------
    case 'rig_vip_skybox': {
      // Lower deck base & 6 steel H-columns
      addPart(root, new THREE.BoxGeometry(6.16, 0.24, 4.16), SHARED_STAGE_DECK_MAT, disposables, 0, 0.12, 0);
      for (const cx of [-2.85, 0, 2.85]) {
        for (const cz of [-1.85, 1.85]) {
          addPart(root, new THREE.BoxGeometry(0.22, 4.3, 0.22), SHARED_STEEL_MAT, disposables, cx, 2.27, cz);
        }
      }
      // Upper VIP observation floor + slim overhanging canopy roof
      addPart(root, new THREE.BoxGeometry(6.2, 0.26, 4.2), SHARED_STAGE_DECK_MAT, disposables, 0, 2.28, 0);
      addPart(root, new THREE.BoxGeometry(6.24, 0.22, 4.24), SHARED_CANOPY_DARK_MAT, disposables, 0, 4.49, 0);
      // Tinted smoked-glass balustrades on upper level
      addPart(root, new THREE.BoxGeometry(5.96, 0.96, 0.06), MAT_TINTED_GLASS, disposables, 0, 2.88, 2.02);
      addPart(root, new THREE.BoxGeometry(0.06, 0.96, 3.96), MAT_TINTED_GLASS, disposables, -3.02, 2.88, 0);
      addPart(root, new THREE.BoxGeometry(0.06, 0.96, 3.96), MAT_TINTED_GLASS, disposables, 3.02, 2.88, 0);
      // Lounge sofas & bar counter on both tiers
      addPart(root, new THREE.BoxGeometry(2.2, 0.56, 0.8), MAT_LOUNGE_LEATHER, disposables, -1.5, 2.68, -1.1);
      addPart(root, new THREE.BoxGeometry(2.2, 0.56, 0.8), MAT_LOUNGE_LEATHER, disposables, 1.5, 2.68, -1.1);
      addPart(root, new THREE.BoxGeometry(2.8, 1.02, 0.65), SHARED_BODY_MAT, disposables, 0, 0.74, -1.25);
      // Glowing VIP fascia accent bars
      const accentMat = makeGlowMat(0xf59e0b, disposables);
      addPart(root, new THREE.BoxGeometry(6.16, 0.08, 0.08), accentMat, disposables, 0, 2.28, 2.11);
      addPart(root, new THREE.BoxGeometry(6.16, 0.06, 0.06), accentMat, disposables, 0, 4.38, 2.11);
      addPart(root, new THREE.BoxGeometry(5.96, 0.04, 0.04), accentMat, disposables, 0, 3.36, 2.02);

      customUpdate = (_time, _dt, cs, audio, primary) => {
        const { on, dimmer } = isGroupLit(data, cs, 'movingHeads');
        accentMat.emissive.setHex(0xffbe4f).lerp(primary, 0.35);
        accentMat.emissiveIntensity = on ? (1.25 + audio.bass * 0.45) * dimmer : 0.14;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 23. RIG CAMERA JIB (ANIMATED BROADCAST TECHNOCRANE + ORANGE CASTERS + TALLY LED + OLED)
    // ------------------------------------------------------------------------
    case 'rig_camera_jib': {
      // Wheeled dolly base with Stage Lab orange polyurethane casters, steel forks & brass brake pins
      addPart(root, new THREE.BoxGeometry(1.56, 0.22, 1.56), SHARED_POWDER_COAT_MAT, disposables, 0, 0.28, 0);
      for (const wx of [-0.66, 0.66]) {
        for (const wz of [-0.66, 0.66]) {
          addPart(root, new THREE.CylinderGeometry(0.14, 0.14, 0.1, 14), SHARED_ORANGE_CASTER_MAT, disposables, wx, 0.14, wz, 0, 0, Math.PI / 2);
          addPart(root, new THREE.BoxGeometry(0.15, 0.16, 0.15), SHARED_STEEL_MAT, disposables, wx, 0.19, wz);
          addPart(root, new THREE.CylinderGeometry(0.018, 0.018, 0.18, 6), SHARED_BRASS_MAT, disposables, wx, 0.14, wz, 0, 0, Math.PI / 2);
        }
      }
      addPart(root, new THREE.CylinderGeometry(0.16, 0.22, 1.56, 14), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 1.12, 0);
      // Copper telemetry umbilical coil on rear of column
      const jibCable = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0.06, 0.42, -0.22),
        new THREE.Vector3(0.16, 0.92, -0.34),
        new THREE.Vector3(-0.08, 1.48, -0.28),
        new THREE.Vector3(0, 1.84, -0.18),
      ]);
      addPart(root, new THREE.TubeGeometry(jibCable, 14, 0.016, 7, false), SHARED_COPPER_CABLE_MAT, disposables);
      // Broadcast Telemetry Screen on column
      const jibOledTex = createDmxOledTexture('CAM 1 • 4K60');
      const jibOledMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        map: jibOledTex,
        emissiveMap: jibOledTex,
        emissive: new THREE.Color(0x38bdf8),
        emissiveIntensity: 0.75,
        roughness: 0.18,
      });
      disposables.push(jibOledTex, jibOledMat);
      addPart(root, new THREE.PlaneGeometry(0.28, 0.14), jibOledMat, disposables, 0, 1.32, 0.19);

      const panGrp = new THREE.Group();
      panGrp.position.set(0, 1.92, 0);
      root.add(panGrp);

      const boomGrp = new THREE.Group();
      panGrp.add(boomGrp);
      // Long black broadcast crane boom
      addPart(boomGrp, new THREE.BoxGeometry(0.22, 0.26, 4.9), SHARED_POWDER_COAT_MAT, disposables, 0, 0, 1.15);
      addPart(boomGrp, new THREE.BoxGeometry(0.26, 0.06, 4.8), SHARED_BRUSHED_ALU_MAT, disposables, 0, 0.14, 1.15);
      // Counterweight steel barbell plates at rear
      addPart(boomGrp, new THREE.CylinderGeometry(0.26, 0.26, 0.56, 16), SHARED_STEEL_MAT, disposables, 0, -0.04, -1.28, 0, 0, Math.PI / 2);
      // Stabilized 3-axis remote camera head at tip
      const camHead = new THREE.Group();
      camHead.position.set(0, -0.34, 3.52);
      addPart(camHead, new THREE.BoxGeometry(0.08, 0.42, 0.08), SHARED_BRUSHED_ALU_MAT, disposables, -0.22, 0.18, 0);
      addPart(camHead, new THREE.BoxGeometry(0.08, 0.42, 0.08), SHARED_BRUSHED_ALU_MAT, disposables, 0.22, 0.18, 0);
      addPart(camHead, createBeveledChassisGeometry(0.32, 0.26, 0.48, 0.01), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 0, 0);
      addPart(camHead, new THREE.CylinderGeometry(0.11, 0.09, 0.28, 16), SHARED_BRUSHED_ALU_MAT, disposables, 0, 0, 0.34, Math.PI / 2);
      addPart(camHead, new THREE.BoxGeometry(0.26, 0.2, 0.08), SHARED_DARK_MAT, disposables, 0, 0, 0.435);
      addPart(camHead, new THREE.CircleGeometry(0.1, 14), SHARED_DICHROIC_GLASS_MAT, disposables, 0, 0, 0.482);
      const tallyMat = makeGlowMat(0xef4444, disposables);
      addPart(camHead, new THREE.BoxGeometry(0.09, 0.05, 0.04), tallyMat, disposables, 0, 0.16, 0.2);
      boomGrp.add(camHead);

      customUpdate = (time, _dt, cs) => {
        const s = 0.28 + cs.movementSpeed * 0.45;
        panGrp.rotation.y = Math.sin(time * s) * 0.55;
        boomGrp.rotation.x = -0.28 + Math.cos(time * s * 0.85) * 0.22;
        camHead.rotation.x = -boomGrp.rotation.x + 0.12;
        tallyMat.emissiveIntensity = cs.masterPower ? 2.8 : 0.1;
        jibOledMat.emissiveIntensity = cs.masterPower ? 0.95 : 0.15;
      };
      break;
    }

    // ------------------------------------------------------------------------
    // 24. RIG SPOT TOWER (ELEVATED LAYHER SCAFFOLD + ROSETTE COLLARS + LIVE FOLLOWSPOT)
    // ------------------------------------------------------------------------
    case 'rig_spot_tower': {
      addPart(root, createBeveledChassisGeometry(2.38, 0.26, 2.38, 0.026), SHARED_POWDER_COAT_MAT, disposables, 0, 0.13, 0);
      // 4 vertical scaffold legs + baseplates
      for (const sx of [-1.02, 1.02]) {
        for (const sz of [-1.02, 1.02]) {
          addPart(root, new THREE.CylinderGeometry(0.045, 0.045, 6.35, 10), SHARED_BRUSHED_ALU_MAT, disposables, sx, 3.4, sz);
          addPart(root, new THREE.BoxGeometry(0.2, 0.04, 0.2), SHARED_STEEL_MAT, disposables, sx, 0.28, sz);
        }
      }
      // 4 horizontal brace tiers + Layher rosette rings, diagonal X-braces, gusset plates & brass pins
      for (let t = 0; t < 4; t++) {
        const ty = 1.2 + t * 1.18;
        for (const sx of [-1.02, 1.02]) {
          for (const sz of [-1.02, 1.02]) {
            addPart(root, new THREE.CylinderGeometry(0.082, 0.082, 0.024, 12), SHARED_STEEL_MAT, disposables, sx, ty, sz);
            addPart(root, new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), SHARED_BRASS_MAT, disposables, sx, ty, sz, 0, 0, Math.PI / 2);
          }
        }
        addPart(root, new THREE.BoxGeometry(2.1, 0.045, 0.045), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, ty, 1.02);
        addPart(root, new THREE.BoxGeometry(2.1, 0.045, 0.045), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, ty, -1.02);
        addPart(root, new THREE.BoxGeometry(0.045, 0.045, 2.1), SHARED_ALUMINUM_TRUSS_MAT, disposables, 1.02, ty, 0);
        addPart(root, new THREE.BoxGeometry(0.045, 0.045, 2.1), SHARED_ALUMINUM_TRUSS_MAT, disposables, -1.02, ty, 0);
        if (t < 3) {
          addPart(root, new THREE.BoxGeometry(0.032, 2.28, 0.032), SHARED_ALUMINUM_TRUSS_MAT, disposables, 0, ty + 0.59, 1.02, 0, 0, t % 2 === 0 ? 1.04 : -1.04);
          addPart(root, new THREE.BoxGeometry(0.032, 2.28, 0.032), SHARED_ALUMINUM_TRUSS_MAT, disposables, 1.02, ty + 0.59, 0, t % 2 === 0 ? 1.04 : -1.04, 0, 0);
          addPart(root, new THREE.BoxGeometry(0.032, 2.28, 0.032), SHARED_ALUMINUM_TRUSS_MAT, disposables, -1.02, ty + 0.59, 0, t % 2 === 0 ? -1.04 : 1.04, 0, 0);
        }
      }
      // Access ladder on back face
      for (let r = 0; r < 12; r++) {
        addPart(root, new THREE.BoxGeometry(0.46, 0.03, 0.03), MAT_HAZARD_YELLOW, disposables, 0, 0.55 + r * 0.36, -1.04);
      }
      // Elevated operator platform + diamond-tread steel floor + weather canopy cap
      addPart(root, new THREE.BoxGeometry(2.26, 0.16, 2.26), SHARED_DIAMOND_TREAD_MAT, disposables, 0, 4.78, 0);
      addPart(root, createBeveledChassisGeometry(2.38, 0.16, 2.38, 0.025), SHARED_CANOPY_DARK_MAT, disposables, 0, 6.66, 0);
      addPart(root, new THREE.BoxGeometry(2.12, 0.05, 0.05), MAT_HAZARD_YELLOW, disposables, 0, 5.76, 1.02);
      // Mounted xenon followspot on deck with parabolic optical housing & CNC heatsink
      const spotHead = new THREE.Group();
      spotHead.position.set(0, 5.88, 0.25);
      addPart(spotHead, createBeveledChassisGeometry(0.42, 0.32, 1.08, 0.014), SHARED_POWDER_COAT_MAT, disposables, 0, 0, 0);
      attachHeatsinkFins(spotHead, 0.4, 0.055, 0.45, 6, 0, 0.18, -0.15, true);
      attachRearNeutrikPanel(spotHead, 0.32, 0, -0.542, disposables, 0.8);
      addPart(spotHead, new THREE.CylinderGeometry(0.15, 0.18, 0.42, 16), SHARED_ANODIZED_BLACK_MAT, disposables, 0, 0, 0.65, Math.PI / 2);
      const lensMat = makeGlowMat(0xfff8eb, disposables);
      addPart(spotHead, new THREE.CircleGeometry(0.14, 16), lensMat, disposables, 0, 0, 0.86);
      attachOpticalReflectorLens(spotHead, 0.15, 0, 0, 0.86, Math.PI / 2, false, disposables);

      const beamMat = createLightweightBeamConeMaterial(true, { uvOriginAtZero: true });
      const beamGeo = new THREE.CylinderGeometry(2.4, 0.18, 28, 28, 3, true);
      beamGeo.translate(0, 14, 0);
      beamGeo.rotateX(Math.PI / 2);
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.set(0, 0, 0.87);
      beam.userData.excludeFromBounds = true;
      spotHead.add(beam);
      disposables.push(beamGeo, beamMat);
      root.add(spotHead);

      customUpdate = (time, _dt, cs, audio, primary) => {
        const { on, dimmer, cal, pFx } = isGroupLit(instObj.data, cs, 'movingHeads');
        const spd = (0.38 + cs.movementSpeed * 0.72) * pFx.speedMul;
        const lm = pFx.lightMode;
        const panMul = lm === 'sweep' ? 1.55 : lm === 'circle' ? 1.25 : 1.0;
        const panRaw = Math.sin(time * spd) * 0.48 * panMul * pFx.spreadMul + cal.panOffset * 0.85;
        const tiltRaw =
          (lm === 'circle' ? 0.24 + Math.cos(time * spd) * 0.18 : 0.24 + Math.cos(time * 0.44 * pFx.speedMul) * 0.06) -
          cal.tiltOffset * 0.65;
        spotHead.rotation.y = cal.invertPan ? -panRaw : panRaw;
        spotHead.rotation.x = cal.invertTilt ? -tiltRaw : tiltRaw;
        const modeWide = lm === 'wash' ? 1.38 : lm === 'blinder' ? 1.55 : 1.0;
        const beamThick = THREE.MathUtils.clamp(
          (cs.beamZoom ?? 1.0) * (cal.beamThickness ?? 1.0) * pFx.spreadMul * modeWide,
          0.35,
          2.6
        );
        beam.scale.set(beamThick, beamThick, 1);
        const strobeGate =
          lm === 'strobe' || cs.manualStrobeHold
            ? Math.sin(time * 42 * pFx.speedMul) > 0
              ? 1.45
              : 0.04
            : pFx.chop
              ? computeChopGate(time, pFx.speedMul)
              : 1;
        const blindBoost = lm === 'blinder' ? 1.65 : 1;
        const effDim = dimmer * strobeGate * blindBoost;
        beam.visible = on && effDim > 0.02;
        if (pFx.color) {
          _tmpCol.set(pFx.color);
        } else {
          _tmpCol.setHex(0xfff6e5).lerp(primary, 0.25);
        }
        lensMat.emissive.copy(_tmpCol);
        lensMat.emissiveIntensity = on ? 2.5 * effDim : 0.08;
        if (beam.visible) {
          beamMat.uniforms.uColor.value.copy(_tmpCol);
          beamMat.uniforms.uIntensity.value = Math.min(
            1.15,
            (0.36 + audio.high * 0.18) * effDim * (0.5 + (cs.hazeDensity ?? 0.45))
          );
        }
      };
      break;
    }
  }

  return instObj;
}
