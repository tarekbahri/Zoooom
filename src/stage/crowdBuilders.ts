import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { CrowdBlockType, VoxelBlock } from '../types/stage';
import type { VoxelBlockInstance } from './fixtureBuilders';
import { getOrBuildBatchedTemplate } from './mergedTemplates';
import {
  SHARED_ALUMINUM_TRUSS_MAT,
  SHARED_ANODIZED_BLACK_MAT,
  SHARED_BRASS_MAT,
  SHARED_BRUSHED_ALU_MAT,
  SHARED_CANOPY_DARK_MAT,
  SHARED_COPPER_CABLE_MAT,
  SHARED_DIAMOND_TREAD_MAT,
  SHARED_POWDER_COAT_MAT,
  SHARED_STAGE_DECK_MAT,
  SHARED_UNIT_BOX_GEO,
  SHARED_UNIT_WIRE_GEO,
} from './sharedMaterials';
import { createBeveledChassisGeometry } from './hardwareReplicas';
import { createControlConsoleUiTexture } from './stageTextures';

function attachBoxHitbox(
  root: THREE.Group,
  id: string,
  w: number,
  h: number,
  d: number,
  cy?: number
) {
  const centerY = cy ?? h / 2;
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitBox = new THREE.Mesh(SHARED_UNIT_BOX_GEO, hitMat);
  hitBox.scale.set(w, h, d);
  hitBox.position.set(0, centerY, 0);
  hitBox.userData.blockId = id;
  hitBox.userData.isCollider = true;
  hitBox.userData.excludeFromBounds = true;
  root.add(hitBox);

  const wireMat = new THREE.LineBasicMaterial({
    color: 0x22d3ee,
    transparent: true,
    opacity: 0.92,
  });
  const highlightWire = new THREE.LineSegments(SHARED_UNIT_WIRE_GEO, wireMat);
  highlightWire.scale.set(w + 0.04, h + 0.04, d + 0.04);
  highlightWire.position.set(0, centerY, 0);
  highlightWire.visible = false;
  highlightWire.userData.excludeFromBounds = true;
  root.add(highlightWire);
  return { hitBox, highlightWire, hitMat, wireMat };
}

// 1. Mojo-Style Folding Aluminum Crowd Barrier (Rendered globally via InstancedStageBatcher)
function buildMojoBarrier(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.order = 'YXZ';
  root.rotation.set(data.rotX ?? 0, data.rotY, data.rotZ ?? 0);

  const tmpl = getOrBuildBatchedTemplate(data);
  if (tmpl) {
    root.userData.localSolidBox = tmpl.localBox;
  }

  const { hitBox, highlightWire, hitMat, wireMat } = attachBoxHitbox(
    root,
    data.id,
    1.0,
    1.14,
    1.08,
    0.57
  );

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 1.0,
    boxH: 1.14,
    boxD: 1.08,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update() {},
    dispose() {
      hitMat.dispose();
      wireMat.dispose();
    },
  };
}

export type CrowdGender = 'male' | 'female';
export type CrowdPoseMode =
  | 'nod'
  | 'raise_one'
  | 'raise_both'
  | 'phone'
  | 'clap'
  | 'jump'
  | 'lean_rail';
export type CrowdHeadwear =
  | 'hair_short'
  | 'hair_vol'
  | 'hair_long'
  | 'cap'
  | 'bucket_hat'
  | 'beanie'
  | 'hoodie_up';

export interface CrowdPersonSeed {
  x: number;
  z: number;
  yaw: number;
  gender: CrowdGender;
  scaleY: number;
  scaleXZ: number;
  phase: number;
  swaySpeed: number;
  poseMode: CrowdPoseMode;
  isFrontRow: boolean;
  isRightArm: boolean;
  armPhase: number;
  headwear: CrowdHeadwear;
  hasGlasses: boolean;
  hasBackpack: boolean;
  hasWristband: boolean;
  topColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  shoeColor: number;
  wristbandColor: number;
}

export interface WorldCrowdPersonSeed extends CrowdPersonSeed {
  wx: number;
  wy: number;
  wz: number;
  worldYaw: number;
}

export type SecurityGuardPose =
  | 'arms_crossed'
  | 'hands_clasped'
  | 'radio_watch'
  | 'flashlight_watch';

export interface SecurityGuardSeed {
  wx: number;
  wy: number;
  wz: number;
  worldYaw: number;
  scaleY: number;
  scaleXZ: number;
  phase: number;
  poseMode: SecurityGuardPose;
  hasCap: boolean;
  skinColor: number;
  hairColor: number;
}

export interface ArenaCrowdAndPitLayout {
  crowdPeople: WorldCrowdPersonSeed[];
  securityGuards: SecurityGuardSeed[];
}

export const TARGET_FESTIVAL_CROWD_COUNT = 2240;

const STREETWEAR_TOPS_MALE = [
  0x151921, // Jet black hoodie
  0x252a34, // Charcoal tee
  0x2e3829, // Dark olive utility
  0x19253a, // Midnight navy
  0x332c2f, // Washed dark plum
  0x3a2427, // Deep burgundy jacket
  0x1c2b28, // Forest pine
  0x4a4e57, // Heather graphite
  0x3b3329, // Espresso sand
  0x9aa3b2, // Cool ash streetwear tee
];

const STREETWEAR_TOPS_FEMALE = [
  0x181b24, // Black cropped hoodie
  0x432036, // Deep magenta plum
  0x1e2c3e, // Midnight cobalt
  0x59262e, // Crimson berry top
  0x243430, // Sage pine
  0x3d354b, // Smoked violet
  0xa89f96, // Warm oatmeal festival tee
  0x2e2a28, // Espresso knit
  0x162b38, // Deep teal top
  0x51463a, // Warm taupe jacket
];

const STREETWEAR_PANTS = [
  0x12151b, // Black cargo
  0x233145, // Washed blue denim
  0x1e222b, // Dark charcoal jeans
  0x2c3227, // Olive cargo
  0x172133, // Deep indigo denim
  0x30353d, // Slate stone denim
];

const SKIN_TONES = [
  0xeac1a2, // Fair warm
  0xd8a37e, // Light-medium olive
  0xc2875e, // Golden tan
  0x9e6643, // Medium brown
  0x7a492f, // Deep chestnut
  0x593421, // Rich dark
];

const HAIR_AND_CAP_COLORS = [
  0x141110, // Jet black
  0x2c1f17, // Dark espresso
  0x4b3423, // Chestnut brown
  0x6b5038, // Warm ash brown
  0x1d242e, // Charcoal cap/beanie
  0x2c3428, // Olive hat
  0x192436, // Navy hat
  0x57242a, // Maroon beanie/cap
];

const SHOE_COLORS = [
  0x181b22, // Black sneaker
  0x2e323c, // Charcoal sneaker
  0xdce2eb, // Crisp white street sneaker
  0x4a433c, // Stone suede
];

const WRISTBAND_COLORS = [
  0x22d3ee, // Cyan LED band
  0xf43f5e, // Magenta LED band
  0x34d399, // Emerald LED band
  0xfbbf24, // Amber LED band
  0xa855f7, // Violet LED band
];

export function getCrowdDims(variant: CrowdBlockType): { w: number; h: number; d: number } {
  if (variant === 'crowd_small') return { w: 1.6, h: 1.9, d: 1.6 };
  if (variant === 'crowd_row') return { w: 3.6, h: 1.9, d: 1.4 };
  return { w: 4.6, h: 1.9, d: 4.6 };
}

function seededRand(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function buildPersonSeed(
  x: number,
  z: number,
  seedBase: number,
  opts?: {
    forcePhoneOrRaise?: boolean;
    isFrontRow?: boolean;
    depthNormalized?: number; // 0 = front rail, 1 = far back
  }
): CrowdPersonSeed {
  const r1 = seededRand(seedBase + 1);
  const r2 = seededRand(seedBase + 2);
  const r3 = seededRand(seedBase + 3);
  const r4 = seededRand(seedBase + 4);
  const r5 = seededRand(seedBase + 5);
  const r6 = seededRand(seedBase + 6);
  const r7 = seededRand(seedBase + 7);
  const r8 = seededRand(seedBase + 8);
  const r9 = seededRand(seedBase + 9);
  const r10 = seededRand(seedBase + 10);

  const isFrontRow = Boolean(opts?.isFrontRow);
  const depthNorm = opts?.depthNormalized ?? (isFrontRow ? 0.05 : 0.45);
  const gender: CrowdGender = r10 > 0.52 ? 'female' : 'male';

  // Realistic human height distribution (female ~1.58-1.78m, male ~1.68-1.93m; canonical = 1.76m)
  const heightMeters =
    gender === 'female' ? 1.58 + r4 * 0.2 : 1.68 + r4 * 0.25;
  const scaleY = heightMeters / 1.76;
  const scaleXZ =
    gender === 'female' ? 0.84 + r1 * 0.16 : 0.92 + r1 * 0.21;

  let poseMode: CrowdPoseMode = 'nod';
  if (isFrontRow) {
    if (r5 > 0.72) poseMode = 'jump';
    else if (r5 > 0.46) poseMode = 'raise_both';
    else if (r5 > 0.26) poseMode = 'lean_rail';
    else if (r5 > 0.12) poseMode = 'phone';
    else poseMode = 'raise_one';
  } else if (opts?.forcePhoneOrRaise) {
    poseMode = r5 > 0.52 ? 'phone' : r5 > 0.25 ? 'jump' : 'raise_one';
  } else if (depthNorm > 0.68) {
    // Back rows groove comfortably, film phones, clap, and cheer intermittently
    if (r5 > 0.87) poseMode = 'phone';
    else if (r5 > 0.76) poseMode = 'raise_one';
    else if (r5 > 0.62) poseMode = 'clap';
    else if (r5 > 0.52) poseMode = 'raise_both';
    else poseMode = 'nod';
  } else {
    if (r5 > 0.85) poseMode = 'phone';
    else if (r5 > 0.69) poseMode = 'jump';
    else if (r5 > 0.55) poseMode = 'raise_both';
    else if (r5 > 0.41) poseMode = 'clap';
    else if (r5 > 0.26) poseMode = 'raise_one';
    else poseMode = 'nod';
  }

  let headwear: CrowdHeadwear = 'hair_short';
  if (gender === 'female') {
    if (r6 > 0.88) headwear = 'hoodie_up';
    else if (r6 > 0.77) headwear = 'cap';
    else if (r6 > 0.67) headwear = 'bucket_hat';
    else if (r6 > 0.58) headwear = 'beanie';
    else if (r6 > 0.25) headwear = 'hair_long';
    else headwear = 'hair_vol';
  } else {
    if (r6 > 0.86) headwear = 'hoodie_up';
    else if (r6 > 0.71) headwear = 'cap';
    else if (r6 > 0.60) headwear = 'bucket_hat';
    else if (r6 > 0.49) headwear = 'beanie';
    else if (r6 > 0.34) headwear = 'hair_vol';
    else if (r6 > 0.24) headwear = 'hair_long';
    else headwear = 'hair_short';
  }

  const topsPalette =
    gender === 'female' ? STREETWEAR_TOPS_FEMALE : STREETWEAR_TOPS_MALE;
  const topColor = topsPalette[Math.floor(r5 * topsPalette.length) % topsPalette.length];

  return {
    x,
    z,
    yaw: isFrontRow ? (r3 - 0.5) * 0.24 : (r3 - 0.5) * 0.48,
    gender,
    scaleY,
    scaleXZ,
    phase: r2 * Math.PI * 2,
    swaySpeed: 1.45 + r3 * 0.95,
    poseMode,
    isFrontRow,
    isRightArm: r7 > 0.45,
    armPhase: r3 * Math.PI * 2,
    headwear,
    hasGlasses: r8 > 0.74,
    hasBackpack: !isFrontRow && r9 > 0.82,
    hasWristband:
      poseMode === 'raise_both' ||
      poseMode === 'jump' ||
      poseMode === 'raise_one' ||
      poseMode === 'phone' ||
      poseMode === 'lean_rail'
        ? r8 > 0.32
        : false,
    topColor,
    pantsColor:
      STREETWEAR_PANTS[Math.floor(r6 * STREETWEAR_PANTS.length) % STREETWEAR_PANTS.length],
    skinColor: SKIN_TONES[Math.floor(r7 * SKIN_TONES.length) % SKIN_TONES.length],
    hairColor:
      headwear === 'hoodie_up'
        ? topColor
        : HAIR_AND_CAP_COLORS[
            Math.floor(r2 * HAIR_AND_CAP_COLORS.length) % HAIR_AND_CAP_COLORS.length
          ],
    shoeColor: SHOE_COLORS[Math.floor(r1 * SHOE_COLORS.length) % SHOE_COLORS.length],
    wristbandColor:
      WRISTBAND_COLORS[Math.floor(r8 * WRISTBAND_COLORS.length) % WRISTBAND_COLORS.length],
  };
}

export function generateCrowdSeeds(
  variant: CrowdBlockType,
  data: VoxelBlock
): CrowdPersonSeed[] {
  const seeds: CrowdPersonSeed[] = [];
  const baseSeed = Math.round(data.gx * 31 + data.gz * 17) + 101;

  if (variant === 'crowd_small') {
    const offsets: Array<[number, number]> = [
      [0, 0],
      [-0.52, -0.35],
      [0.48, -0.38],
      [-0.58, 0.34],
      [0.54, 0.32],
      [-0.08, -0.62],
      [0.12, 0.62],
      [-0.54, -0.02],
      [0.52, -0.04],
    ];
    for (let i = 0; i < offsets.length; i++) {
      const r1 = seededRand(baseSeed + i * 19 + 11);
      const r2 = seededRand(baseSeed + i * 19 + 12);
      seeds.push(
        buildPersonSeed(
          offsets[i][0] + (r1 - 0.5) * 0.14,
          offsets[i][1] + (r2 - 0.5) * 0.14,
          baseSeed + i * 19
        )
      );
    }
    return seeds;
  }

  if (variant === 'crowd_row') {
    const cols = 8;
    const width = 3.38;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col;
        const r1 = seededRand(baseSeed + i * 23 + 11);
        const r2 = seededRand(baseSeed + i * 23 + 12);
        const baseX = -width / 2 + (col / (cols - 1)) * width + (row === 1 ? 0.19 : 0);
        const baseZ = row === 0 ? -0.34 : 0.34;
        seeds.push(
          buildPersonSeed(
            Math.max(-1.74, Math.min(1.74, baseX + (r1 - 0.5) * 0.12)),
            baseZ + (r2 - 0.5) * 0.12,
            baseSeed + i * 23,
            { isFrontRow: row === 0 }
          )
        );
      }
    }
    return seeds;
  }

  // 'crowd_large': 42 concertgoers staggered across 4.6m x 4.6m
  const cols = 7;
  const rows = 6;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const i = row * cols + col;
      const r1 = seededRand(baseSeed + i * 29 + 11);
      const r2 = seededRand(baseSeed + i * 29 + 12);
      const bx = -2.02 + (col / (cols - 1)) * 4.04 + (row % 2 === 1 ? 0.22 : -0.1);
      const bz = -2.0 + (row / (rows - 1)) * 4.0;
      seeds.push(
        buildPersonSeed(
          Math.max(-2.18, Math.min(2.18, bx + (r1 - 0.5) * 0.24)),
          Math.max(-2.18, Math.min(2.18, bz + (r2 - 0.5) * 0.24)),
          baseSeed + i * 29,
          { forcePhoneOrRaise: i % 9 === 0 }
        )
      );
    }
  }
  return seeds;
}

interface GroundObstacle {
  x: number;
  z: number;
  hw: number;
  hd: number;
  kind: 'barrier' | 'foh' | 'hardware';
}

function estimateBlockGroundHalfExtents(b: VoxelBlock): { hw: number; hd: number } {
  if (b.type === 'mojo_barrier') return { hw: 0.52, hd: 0.58 };
  if (b.type === 'foh_booth') return { hw: 1.95, hd: 1.75 };
  if (b.type === 'stage_block') {
    const w = b.scaleW ?? 2;
    const d = b.shape === 'cylinder' ? w : b.shape === 'wedge' ? Math.max(1, w * 0.5) : 2.2;
    const c = Math.abs(Math.cos(b.rotY));
    const s = Math.abs(Math.sin(b.rotY));
    return { hw: (w * c + d * s) * 0.5 + 0.15, hd: (w * s + d * c) * 0.5 + 0.15 };
  }
  if (b.type === 'subwoofer') return { hw: 0.72, hd: 0.55 };
  if (b.type === 'rig_concrete_ballast' || b.type === 'rig_water_ballast') {
    return { hw: 0.9, hd: 0.9 };
  }
  if (b.type === 'truss_vertical' || b.type === 'rig_distro_rack' || b.type === 'rig_flight_case') {
    return { hw: 0.65, hd: 0.65 };
  }
  return { hw: 0.55, hd: 0.55 };
}

function collidesObstacle(x: number, z: number, pad: number, obs: GroundObstacle[]): boolean {
  for (let i = 0; i < obs.length; i++) {
    const o = obs[i];
    if (Math.abs(x - o.x) < o.hw + pad && Math.abs(z - o.z) < o.hd + pad) {
      return true;
    }
  }
  return false;
}

/**
 * Generates the unified festival audience field (2,000+ instanced people when crowd blocks exist)
 * plus 6-8 distinct security guard figures stationed inside the front-of-stage Mojo barricade pit.
 */
export function generateArenaCrowdAndPitLayout(blocks: VoxelBlock[]): ArenaCrowdAndPitLayout {
  const crowdBlocks: VoxelBlock[] = [];
  const barrierBlocks: VoxelBlock[] = [];
  const obstacles: GroundObstacle[] = [];
  const fohCenters: Array<{ x: number; z: number }> = [];

  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    if (b.type === 'crowd_small' || b.type === 'crowd_row' || b.type === 'crowd_large') {
      crowdBlocks.push(b);
      continue;
    }
    if (b.type === 'mojo_barrier') {
      barrierBlocks.push(b);
      const c = Math.abs(Math.cos(b.rotY));
      const s = Math.abs(Math.sin(b.rotY));
      obstacles.push({
        x: b.gx,
        z: b.gz,
        hw: 0.52 * c + 0.56 * s,
        hd: 0.52 * s + 0.56 * c,
        kind: 'barrier',
      });
      continue;
    }
    if (b.gy < 2.2) {
      const ext = estimateBlockGroundHalfExtents(b);
      obstacles.push({
        x: b.gx,
        z: b.gz,
        hw: ext.hw,
        hd: ext.hd,
        kind: b.type === 'foh_booth' ? 'foh' : 'hardware',
      });
      if (b.type === 'foh_booth') {
        fohCenters.push({ x: b.gx, z: b.gz });
      }
    }
  }

  // 1. Place 6-8 Security Guards inside the security pit gap behind Mojo barriers (facing +Z toward crowd)
  const securityGuards: SecurityGuardSeed[] = [];
  if (barrierBlocks.length > 0) {
    // Prefer primary front-facing barrier line; if 360-degree pit, sample across all barrier blocks
    const frontFacingBarriers = barrierBlocks.filter((b) => Math.cos(b.rotY) > 0.55);
    const guardSource =
      frontFacingBarriers.length >= 4
        ? [...frontFacingBarriers].sort((a, b) => a.gx - b.gx)
        : [...barrierBlocks].sort(
            (a, b) => Math.atan2(a.gz, a.gx) - Math.atan2(b.gz, b.gx)
          );

    const guardCount = guardSource.length >= 10 ? 7 : 6;
    const guardPoses: SecurityGuardPose[] = [
      'arms_crossed',
      'hands_clasped',
      'radio_watch',
      'flashlight_watch',
      'hands_clasped',
      'arms_crossed',
      'radio_watch',
    ];

    const usedGuardXs: number[] = [];
    for (let gIdx = 0; gIdx < guardCount; gIdx++) {
      const norm = (gIdx + 0.5) / guardCount;
      const bIndex = Math.min(
        guardSource.length - 1,
        Math.max(0, Math.floor(norm * guardSource.length))
      );
      const barrier = guardSource[bIndex];
      // Barrier local +Z points to crowd (sinR, cosR); stage/pit is local -Z (-sinR, -cosR)
      const crowdDirX = Math.sin(barrier.rotY);
      const crowdDirZ = Math.cos(barrier.rotY);

      let gx = barrier.gx - crowdDirX * 0.86;
      let gz = barrier.gz - crowdDirZ * 0.86;

      // Ensure guard never clips hardware (subwoofer) or another guard
      const hwObs = obstacles.filter((o) => o.kind !== 'barrier');
      if (collidesObstacle(gx, gz, 0.28, hwObs)) {
        gx = barrier.gx - crowdDirX * 0.68;
        gz = barrier.gz - crowdDirZ * 0.68;
      }
      if (usedGuardXs.some((px) => Math.abs(px - gx) < 0.7 && Math.abs(gz - barrier.gz) < 2.0)) {
        const tangX = crowdDirZ;
        const tangZ = -crowdDirX;
        gx += tangX * (gIdx % 2 === 0 ? 0.85 : -0.85);
        gz += tangZ * (gIdx % 2 === 0 ? 0.85 : -0.85);
      }
      usedGuardXs.push(gx);

      const s1 = seededRand(gIdx * 53 + 17);
      const s2 = seededRand(gIdx * 53 + 29);
      const s3 = seededRand(gIdx * 53 + 41);

      securityGuards.push({
        wx: Number(gx.toFixed(3)),
        wy: barrier.gy,
        wz: Number(gz.toFixed(3)),
        worldYaw: barrier.rotY + Math.PI + (s1 - 0.5) * 0.26,
        scaleY: (1.76 + s2 * 0.14) / 1.76,
        scaleXZ: 0.98 + s3 * 0.1,
        phase: s1 * Math.PI * 2,
        poseMode: guardPoses[gIdx % guardPoses.length],
        hasCap: gIdx % 3 !== 1,
        skinColor: SKIN_TONES[Math.floor(s2 * SKIN_TONES.length) % SKIN_TONES.length],
        hairColor:
          HAIR_AND_CAP_COLORS[
            Math.floor(s3 * 4) % 4
          ],
      });
    }
  }

  // 2. If no crowd blocks are placed, return guards only (respects Clear Crowd & Empty Arena)
  if (crowdBlocks.length === 0) {
    return { crowdPeople: [], securityGuards };
  }

  // Detect primary front barrier Z line for front-row lean/jump behavior
  let frontBarrierMaxZ = -Infinity;
  let frontBarrierMinZ = Infinity;
  let hasFrontBarrier = false;
  let is360Stage = false;

  if (barrierBlocks.length > 0) {
    const rearFacingCount = barrierBlocks.filter((b) => Math.cos(b.rotY) < -0.5).length;
    const frontFacingCount = barrierBlocks.filter((b) => Math.cos(b.rotY) > 0.5).length;
    is360Stage = rearFacingCount >= 3 && frontFacingCount >= 3;

    for (const b of barrierBlocks) {
      if (Math.cos(b.rotY) > 0.5) {
        hasFrontBarrier = true;
        if (b.gz > frontBarrierMaxZ) frontBarrierMaxZ = b.gz;
        if (b.gz < frontBarrierMinZ) frontBarrierMinZ = b.gz;
      }
    }
  }

  // Estimate stage front edge if no barrier placed
  if (!hasFrontBarrier) {
    let stageMaxZ = 1.6;
    for (const b of blocks) {
      if (b.gy < 2.2 && (b.type === 'stage_block' || b.type === 'subwoofer')) {
        if (b.gz + 1.0 > stageMaxZ) stageMaxZ = b.gz + 1.0;
      }
    }
    frontBarrierMaxZ = stageMaxZ;
    frontBarrierMinZ = stageMaxZ;
  }

  const frontRowCutZ = frontBarrierMaxZ + 2.85;
  const crowdPeople: WorldCrowdPersonSeed[] = [];
  const occupiedCells = new Set<number>();

  const tryClaimCell = (wx: number, wz: number): boolean => {
    const gx = Math.round(wx * 2.35);
    const gz = Math.round(wz * 2.35);
    const key = (gx + 512) * 2048 + (gz + 512);
    if (occupiedCells.has(key)) return false;
    occupiedCells.add(key);
    return true;
  };

  // A. Emit placed Crowd Blocks first
  for (let bIdx = 0; bIdx < crowdBlocks.length; bIdx++) {
    const b = crowdBlocks[bIdx];
    const variant = b.type as CrowdBlockType;
    const seeds = generateCrowdSeeds(variant, b);
    const cosR = Math.cos(b.rotY);
    const sinR = Math.sin(b.rotY);

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i];
      const wx = b.gx + s.x * cosR + s.z * sinR;
      const wz = b.gz - s.x * sinR + s.z * cosR;
      if (collidesObstacle(wx, wz, 0.24, obstacles)) continue;
      tryClaimCell(wx, wz);
      const isFrontRow =
        s.isFrontRow ||
        (!is360Stage && wz >= frontBarrierMinZ + 0.5 && wz <= frontRowCutZ) ||
        (is360Stage && Math.hypot(wx, wz) <= 8.2);
      crowdPeople.push({
        ...s,
        isFrontRow,
        poseMode:
          isFrontRow && s.poseMode === 'nod'
            ? i % 2 === 0
              ? 'lean_rail'
              : 'jump'
            : s.poseMode,
        wx,
        wy: b.gy,
        wz,
        worldYaw: b.rotY + s.yaw,
      });
    }
  }

  // B. Synthesize dense front-rail line directly behind every Mojo barrier (+0.74m crowd lip)
  if (barrierBlocks.length > 0) {
    for (let bi = 0; bi < barrierBlocks.length; bi++) {
      const bar = barrierBlocks[bi];
      const nx = Math.sin(bar.rotY);
      const nz = Math.cos(bar.rotY);
      const tx = nz;
      const tz = -nx;
      for (const lateral of [-0.26, 0.26]) {
        for (const depth of [0.72, 1.24]) {
          if (crowdPeople.length >= TARGET_FESTIVAL_CROWD_COUNT + 160) break;
          const rJit = seededRand(bi * 37 + Math.round(lateral * 10 + depth * 20));
          const wx = bar.gx + nx * (depth + (rJit - 0.5) * 0.14) + tx * lateral;
          const wz = bar.gz + nz * (depth + (rJit - 0.5) * 0.14) + tz * lateral;
          if (collidesObstacle(wx, wz, 0.25, obstacles)) continue;
          if (!tryClaimCell(wx, wz)) continue;
          const seed = buildPersonSeed(0, 0, 9000 + bi * 13 + Math.round(depth * 10 + lateral * 7), {
            isFrontRow: true,
            depthNormalized: 0.02,
          });
          crowdPeople.push({
            ...seed,
            wx,
            wy: bar.gy,
            wz,
            worldYaw: bar.rotY + seed.yaw,
          });
        }
      }
    }
  }

  // C. Expand massive open-air festival arena bowl field up to 2,240+ total crowd figures
  if (crowdPeople.length < TARGET_FESTIVAL_CROWD_COUNT) {
    if (is360Stage) {
      // 360-degree arena radial crowd rings surrounding central island
      let ringIdx = 0;
      for (let rad = 5.4; rad <= 23.0 && crowdPeople.length < TARGET_FESTIVAL_CROWD_COUNT; rad += 0.62) {
        const circumference = 2 * Math.PI * rad;
        const stepAngle = 0.62 / rad;
        const depthNorm = Math.min(1, (rad - 5.4) / 17.6);
        let aIdx = 0;
        for (let ang = 0; ang < Math.PI * 2 - 0.02; ang += stepAngle) {
          aIdx++;
          const seedVal = 20000 + ringIdx * 317 + aIdx * 19;
          const rx = (seededRand(seedVal + 1) - 0.5) * 0.28;
          const rz = (seededRand(seedVal + 2) - 0.5) * 0.28;
          if (depthNorm > 0.72 && seededRand(seedVal + 3) > 0.78) continue;
          const wx = Math.sin(ang) * rad + rx;
          const wz = Math.cos(ang) * rad + rz;
          if (collidesObstacle(wx, wz, 0.28, obstacles)) continue;
          if (!tryClaimCell(wx, wz)) continue;
          // Face inward toward (0, 0) center stage (local forward = -Z -> yaw = atan2(-dx, -dz) = ang)
          const seed = buildPersonSeed(0, 0, seedVal, {
            isFrontRow: rad < 7.2,
            depthNormalized: depthNorm,
          });
          crowdPeople.push({
            ...seed,
            wx,
            wy: 0,
            wz,
            worldYaw: ang + seed.yaw,
          });
          if (crowdPeople.length >= TARGET_FESTIVAL_CROWD_COUNT) break;
        }
        ringIdx++;
        void circumference;
      }
    } else {
      // Frontal festival mainstage bowl: dense staggered pit -> wide FOH -> fog horizon fade
      const startZ = Math.max(-2.0, frontBarrierMaxZ + 1.45);
      const endZ = startZ + 30.5;
      let rowNum = 0;
      for (let z = startZ; z <= endZ && crowdPeople.length < TARGET_FESTIVAL_CROWD_COUNT; z += 0.56) {
        rowNum++;
        const depthNorm = Math.min(1, (z - startZ) / (endZ - startZ));
        const halfWidth = 11.5 + depthNorm * 13.5; // Flares out cleanly from 23m front to 50m rear bowl
        const xStep = 0.54 + depthNorm * 0.16;
        const rowOffset = (rowNum % 2) * (xStep * 0.5);

        let colNum = 0;
        for (let x = -halfWidth + rowOffset; x <= halfWidth; x += xStep) {
          colNum++;
          const seedVal = 30000 + rowNum * 503 + colNum * 23;
          const jitX = (seededRand(seedVal + 1) - 0.5) * 0.26;
          const jitZ = (seededRand(seedVal + 2) - 0.5) * 0.24;
          const wx = x + jitX;
          const wz = z + jitZ;

          // Taper outer rear corners naturally + keep thin walkway gaps near FOH booth
          const edgeRatio = Math.abs(wx) / halfWidth;
          if (depthNorm > 0.65 && edgeRatio > 0.8 && seededRand(seedVal + 3) > 0.62) {
            continue;
          }
          if (
            fohCenters.some(
              (f) => Math.abs(wx - f.x) < 2.2 && Math.abs(wz - f.z) < 2.05
            )
          ) {
            continue;
          }
          if (collidesObstacle(wx, wz, 0.26, obstacles)) continue;
          if (!tryClaimCell(wx, wz)) continue;

          // Slight inward angle toward stage center (0, -2) for wide wing spectators
          const angleToStage = Math.atan2(wx, Math.max(4, wz + 2.5)) * 0.42;
          const seed = buildPersonSeed(0, 0, seedVal, {
            isFrontRow: wz <= frontRowCutZ,
            depthNormalized: depthNorm,
          });
          crowdPeople.push({
            ...seed,
            wx,
            wy: 0,
            wz,
            worldYaw: angleToStage + seed.yaw,
          });
          if (crowdPeople.length >= TARGET_FESTIVAL_CROWD_COUNT) break;
        }
      }
    }
  }

  return { crowdPeople, securityGuards };
}

// 2. Stylized Light-Reactive Concert Crowd Cluster (Rendered globally via InstancedStageBatcher)
function buildCrowdCluster(data: VoxelBlock, variant: CrowdBlockType): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.order = 'YXZ';
  root.rotation.set(data.rotX ?? 0, data.rotY, data.rotZ ?? 0);

  const dims = getCrowdDims(variant);
  root.userData.localSolidBox = new THREE.Box3(
    new THREE.Vector3(-dims.w / 2, 0, -dims.d / 2),
    new THREE.Vector3(dims.w / 2, dims.h, dims.d / 2)
  );

  const { hitBox, highlightWire, hitMat, wireMat } = attachBoxHitbox(
    root,
    data.id,
    dims.w,
    dims.h,
    dims.d,
    dims.h / 2
  );

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: dims.w,
    boxH: dims.h,
    boxD: dims.d,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update() {
      // Rendered and animated on GPU by InstancedStageBatcher
    },
    dispose() {
      hitMat.dispose();
      wireMat.dispose();
    },
  };
}

const _fohMat4 = new THREE.Matrix4();
const _fohEuler = new THREE.Euler();
const _fohQuat = new THREE.Quaternion();
const _fohPos = new THREE.Vector3();
const _fohScale = new THREE.Vector3(1, 1, 1);

function pushFohGeo(
  list: THREE.BufferGeometry[],
  geo: THREE.BufferGeometry,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1
) {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  _fohEuler.set(rx, ry, rz);
  _fohQuat.setFromEuler(_fohEuler);
  _fohPos.set(px, py, pz);
  _fohScale.set(sx, sy, sz);
  _fohMat4.compose(_fohPos, _fohQuat, _fohScale);
  g.applyMatrix4(_fohMat4);
  for (const attr of Object.keys(g.attributes)) {
    if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
      g.deleteAttribute(attr);
    }
  }
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  if (!g.attributes.uv && g.attributes.position) {
    const pos = g.attributes.position;
    const uvs = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uvs[i * 2] = pos.getX(i) * 0.5 + 0.5;
      uvs[i * 2 + 1] = pos.getY(i) * 0.5 + 0.5;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  geo.dispose();
  list.push(g);
}

// 3. FOH (Front of House) Control Tent / Riser
function buildFohBooth(data: VoxelBlock): VoxelBlockInstance {
  const root = new THREE.Group();
  root.position.set(data.gx, data.gy, data.gz);
  root.rotation.order = 'YXZ';
  root.rotation.set(data.rotX ?? 0, data.rotY, data.rotZ ?? 0);

  const bodyGeos: THREE.BufferGeometry[] = [];
  const deckGeos: THREE.BufferGeometry[] = [];
  const darkGeos: THREE.BufferGeometry[] = [];
  const railGeos: THREE.BufferGeometry[] = [];
  const trussGeos: THREE.BufferGeometry[] = [];
  const canopyGeos: THREE.BufferGeometry[] = [];
  const treadGeos: THREE.BufferGeometry[] = [];
  const brassGeos: THREE.BufferGeometry[] = [];
  const copperGeos: THREE.BufferGeometry[] = [];

  pushFohGeo(deckGeos, new THREE.BoxGeometry(3.0, 0.12, 2.6), 0, 0.62, 0);
  pushFohGeo(railGeos, new THREE.BoxGeometry(3.04, 0.13, 0.045), 0, 0.62, 1.3);
  pushFohGeo(railGeos, new THREE.BoxGeometry(3.04, 0.13, 0.045), 0, 0.62, -1.3);
  pushFohGeo(bodyGeos, createBeveledChassisGeometry(2.18, 0.1, 0.62, 0.016), 0, 1.43, -0.56, 0.12, 0, 0);
  pushFohGeo(darkGeos, createBeveledChassisGeometry(2.2, 0.036, 0.085, 0.01), 0, 1.445, -0.26);
  for (const sx of [-1.09, 1.09]) {
    pushFohGeo(bodyGeos, createBeveledChassisGeometry(0.06, 0.14, 0.66, 0.012), sx, 1.45, -0.56, 0.12, 0, 0);
  }
  pushFohGeo(darkGeos, createBeveledChassisGeometry(2.3, 0.72, 0.68, 0.016), 0, 1.04, -0.58);
  for (let r = 0; r < 4; r++) {
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.72, 0.09, 0.02), -0.62, 0.82 + r * 0.12, -0.23);
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.72, 0.09, 0.02), 0.62, 0.82 + r * 0.12, -0.23);
  }
  for (let f = -8; f <= 8; f++) {
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.024, 0.026, 0.042), f * 0.1, 1.495, -0.44, 0.12, 0, 0);
    if (f % 2 === 0) {
      pushFohGeo(brassGeos, new THREE.CylinderGeometry(0.012, 0.014, 0.024, 8), f * 0.1, 1.505, -0.58, 0.12, 0, 0);
    }
  }
  for (const lx of [-0.95, 0.95]) {
    pushFohGeo(railGeos, new THREE.CylinderGeometry(0.008, 0.01, 0.24, 7), lx, 1.58, -0.82, 0.36, 0, 0);
    pushFohGeo(darkGeos, new THREE.CylinderGeometry(0.018, 0.028, 0.06, 8), lx, 1.68, -0.74, 1.25, 0, 0);
  }
  const snakeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.25, 1.32, -0.82),
    new THREE.Vector3(0.45, 0.92, -0.96),
    new THREE.Vector3(0.32, 0.35, -1.08),
    new THREE.Vector3(0.65, 0.04, -1.32),
  ]);
  pushFohGeo(darkGeos, new THREE.TubeGeometry(snakeCurve, 12, 0.042, 8, false));
  const fohCopperCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.24, 1.3, -0.84),
    new THREE.Vector3(-0.36, 0.96, -0.98),
    new THREE.Vector3(-0.14, 0.72, -1.04),
  ]);
  pushFohGeo(copperGeos, new THREE.TubeGeometry(fohCopperCurve, 10, 0.014, 7, false));

  pushFohGeo(darkGeos, new THREE.CylinderGeometry(0.21, 0.21, 0.07, 14), 0.12, 1.24, 0.32);
  pushFohGeo(darkGeos, new THREE.BoxGeometry(0.36, 0.2, 0.055), 0.12, 1.44, 0.51, -0.1, 0, 0);
  pushFohGeo(railGeos, new THREE.CylinderGeometry(0.028, 0.028, 0.56, 8), 0.12, 0.94, 0.32);
  pushFohGeo(railGeos, new THREE.TorusGeometry(0.18, 0.014, 6, 14), 0.12, 0.84, 0.32, Math.PI / 2, 0, 0);
  for (let l = 0; l < 5; l++) {
    const la = (l / 5) * Math.PI * 2;
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.032, 0.024, 0.24), 0.12 + Math.sin(la) * 0.12, 0.69, 0.32 + Math.cos(la) * 0.12, 0, la, 0);
  }

  for (const [lx, lz] of [
    [-1.4, -1.2],
    [0, -1.2],
    [1.4, -1.2],
    [-1.4, 1.2],
    [0, 1.2],
    [1.4, 1.2],
  ]) {
    pushFohGeo(railGeos, new THREE.CylinderGeometry(0.045, 0.045, 0.58, 8), lx, 0.29, lz);
    pushFohGeo(darkGeos, new THREE.CylinderGeometry(0.075, 0.08, 0.028, 8), lx, 0.014, lz);
  }
  for (const lz of [-1.2, 1.2]) {
    for (const bx of [-0.7, 0.7]) {
      pushFohGeo(railGeos, new THREE.CylinderGeometry(0.014, 0.014, 1.48, 6), bx, 0.31, lz, 0, 0, 1.22);
      pushFohGeo(railGeos, new THREE.CylinderGeometry(0.014, 0.014, 1.48, 6), bx, 0.31, lz, 0, 0, -1.22);
    }
  }
  for (const lx of [-1.4, 1.4]) {
    pushFohGeo(railGeos, new THREE.CylinderGeometry(0.014, 0.014, 2.42, 6), lx, 0.31, 0, 1.34, 0, 0);
    pushFohGeo(railGeos, new THREE.CylinderGeometry(0.014, 0.014, 2.42, 6), lx, 0.31, 0, -1.34, 0, 0);
  }

  for (let s = 0; s < 3; s++) {
    pushFohGeo(treadGeos, new THREE.BoxGeometry(0.95, 0.06, 0.26), 0, 0.16 + s * 0.17, 1.32 - s * 0.14);
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.96, 0.015, 0.03), 0, 0.19 + s * 0.17, 1.44 - s * 0.14);
  }

  for (const sx of [-1.45, 1.45]) {
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.03, 0.035, 2.48), sx, 1.54, 0);
    pushFohGeo(railGeos, new THREE.BoxGeometry(0.03, 0.035, 2.48), sx, 1.12, 0);
    for (const sz of [-1.2, 0, 1.2]) {
      pushFohGeo(railGeos, new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), sx, 1.12, sz);
    }
  }
  pushFohGeo(railGeos, new THREE.BoxGeometry(2.9, 0.035, 0.035), 0, 1.52, -1.24);

  for (const cx of [-1.38, 1.38]) {
    for (const cz of [-1.18, 1.18]) {
      for (const ox of [-0.07, 0.07]) {
        for (const oz of [-0.07, 0.07]) {
          pushFohGeo(trussGeos, new THREE.CylinderGeometry(0.024, 0.024, 1.98, 6), cx + ox, 1.67, cz + oz);
        }
      }
      for (let b = 0; b < 5; b++) {
        const y0 = 0.72 + b * 0.37;
        const y1 = y0 + 0.37;
        const ym = (y0 + y1) * 0.5;
        const tilt = b % 2 === 0 ? 0.36 : -0.36;
        pushFohGeo(trussGeos, new THREE.CylinderGeometry(0.01, 0.01, 0.39, 5), cx, ym, cz + 0.07, 0, 0, tilt);
        pushFohGeo(trussGeos, new THREE.CylinderGeometry(0.01, 0.01, 0.39, 5), cx, ym, cz - 0.07, 0, 0, -tilt);
        pushFohGeo(trussGeos, new THREE.CylinderGeometry(0.01, 0.01, 0.39, 5), cx + 0.07, ym, cz, tilt, 0, 0);
        pushFohGeo(trussGeos, new THREE.CylinderGeometry(0.01, 0.01, 0.39, 5), cx - 0.07, ym, cz, -tilt, 0, 0);
      }
      for (const cy of [1.0, 1.65, 2.3]) {
        pushFohGeo(trussGeos, new THREE.BoxGeometry(0.18, 0.02, 0.18), cx, cy, cz);
      }
    }
  }

  pushFohGeo(trussGeos, new THREE.BoxGeometry(2.96, 0.12, 0.12), 0, 2.66, -1.2);
  pushFohGeo(trussGeos, new THREE.BoxGeometry(2.96, 0.12, 0.12), 0, 2.66, 1.2);
  pushFohGeo(trussGeos, new THREE.BoxGeometry(0.12, 0.12, 2.56), -1.4, 2.66, 0);
  pushFohGeo(trussGeos, new THREE.BoxGeometry(0.12, 0.12, 2.56), 1.4, 2.66, 0);
  for (const cx of [-1.38, 1.38]) {
    for (const cz of [-1.18, 1.18]) {
      pushFohGeo(trussGeos, new THREE.BoxGeometry(0.18, 0.18, 0.18), cx, 2.66, cz, 0, Math.PI / 4, 0);
      pushFohGeo(brassGeos, new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), cx, 2.66, cz, 0, 0, Math.PI / 2);
      pushFohGeo(brassGeos, new THREE.CylinderGeometry(0.012, 0.012, 0.22, 6), cx, 0.72, cz, 0, 0, Math.PI / 2);
    }
  }
  pushFohGeo(canopyGeos, new THREE.BoxGeometry(3.08, 0.18, 0.03), 0, 2.63, -1.32);
  pushFohGeo(canopyGeos, new THREE.BoxGeometry(3.08, 0.18, 0.03), 0, 2.63, 1.32);
  pushFohGeo(canopyGeos, new THREE.BoxGeometry(0.03, 0.18, 2.64), -1.52, 2.63, 0);
  pushFohGeo(canopyGeos, new THREE.BoxGeometry(0.03, 0.18, 2.64), 1.52, 2.63, 0);
  pushFohGeo(
    canopyGeos,
    new THREE.ConeGeometry(2.15, 0.34, 4),
    0,
    2.86,
    0,
    0,
    Math.PI / 4,
    0,
    1.06,
    1,
    0.94
  );

  for (const sx of [-0.66, 0, 0.66]) {
    pushFohGeo(bodyGeos, createBeveledChassisGeometry(0.51, 0.29, 0.036, 0.008), sx, 1.56, -0.78, -0.22, 0, 0);
  }

  const disposables: Array<{ dispose: () => void }> = [];
  const uiModes = ['ma_grandma3', 'chamsys_magicq', 'resolume_arena'] as const;
  const screenMats: THREE.MeshStandardMaterial[] = [];
  const xs = [-0.66, 0, 0.66];
  for (let i = 0; i < 3; i++) {
    const tex = createControlConsoleUiTexture(uiModes[i]);
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.35,
      roughness: 0.16,
    });
    const scrGeo = new THREE.PlaneGeometry(0.45, 0.24);
    const scrMesh = new THREE.Mesh(scrGeo, mat);
    scrMesh.position.set(xs[i], 1.564, -0.758);
    scrMesh.rotation.x = -0.22;
    root.add(scrMesh);
    screenMats.push(mat);
    disposables.push(tex, mat, scrGeo);
  }

  const addMerged = (geos: THREE.BufferGeometry[], mat: THREE.Material) => {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (merged) {
      root.add(new THREE.Mesh(merged, mat));
      disposables.push(merged);
    }
  };

  addMerged(bodyGeos, SHARED_POWDER_COAT_MAT);
  addMerged(deckGeos, SHARED_STAGE_DECK_MAT);
  addMerged(darkGeos, SHARED_ANODIZED_BLACK_MAT);
  addMerged(railGeos, SHARED_BRUSHED_ALU_MAT);
  addMerged(trussGeos, SHARED_ALUMINUM_TRUSS_MAT);
  addMerged(canopyGeos, SHARED_CANOPY_DARK_MAT);
  addMerged(treadGeos, SHARED_DIAMOND_TREAD_MAT);
  addMerged(brassGeos, SHARED_BRASS_MAT);
  addMerged(copperGeos, SHARED_COPPER_CABLE_MAT);

  root.userData.localSolidBox = new THREE.Box3(
    new THREE.Vector3(-1.5, 0, -1.3),
    new THREE.Vector3(1.5, 3.03, 1.3)
  );

  const { hitBox, highlightWire, hitMat, wireMat } = attachBoxHitbox(
    root,
    data.id,
    3.0,
    3.02,
    2.6,
    1.51
  );
  disposables.push(hitMat, wireMat);

  return {
    data,
    root,
    hitBox,
    highlightWire,
    boxW: 3.0,
    boxH: 3.02,
    boxD: 2.6,
    setEraserHover(h) {
      highlightWire.visible = h;
    },
    update(_t, _d, consoleState) {
      const activeOutput =
        consoleState.masterPower &&
        !consoleState.momentaryBlackoutHold &&
        consoleState.masterDimmer > 0.01;
      const target = activeOutput ? 1.15 : 0.25;
      for (const m of screenMats) {
        m.emissiveIntensity = target;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
    },
  };
}

export function createCrowdBarrierInstance(data: VoxelBlock): VoxelBlockInstance {
  switch (data.type) {
    case 'mojo_barrier':
      return buildMojoBarrier(data);
    case 'crowd_small':
      return buildCrowdCluster(data, 'crowd_small');
    case 'crowd_row':
      return buildCrowdCluster(data, 'crowd_row');
    case 'crowd_large':
      return buildCrowdCluster(data, 'crowd_large');
    case 'foh_booth':
      return buildFohBooth(data);
    default:
      return buildMojoBarrier(data);
  }
}
