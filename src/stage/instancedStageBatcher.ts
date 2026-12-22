import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ConsoleState, VoxelBlock } from '../types/stage';
import {
  generateArenaCrowdAndPitLayout,
  type SecurityGuardSeed,
  type WorldCrowdPersonSeed,
} from './crowdBuilders';
import {
  getBatchKeyForBlock,
  getOrBuildBatchedTemplate,
  isBatchedStaticBlockType,
} from './mergedTemplates';
import {
  createInstancedCadOutlineBatch,
  type InstancedCadOutlineBatch,
} from './cadOutlines';
import {
  SHARED_CROWD_CLOTH_MAT,
  SHARED_CROWD_GLASSES_MAT,
  SHARED_CROWD_HAIR_MAT,
  SHARED_CROWD_PANTS_MAT,
  SHARED_CROWD_PHONE_MAT,
  SHARED_CROWD_SHADOW_MAT,
  SHARED_CROWD_SHOE_MAT,
  SHARED_CROWD_SKIN_MAT,
  SHARED_CROWD_WRISTBAND_MAT,
  SHARED_GUARD_HAIR_MAT,
  SHARED_GUARD_REFLECTIVE_MAT,
  SHARED_GUARD_SKIN_MAT,
  SHARED_GUARD_UNIFORM_MAT,
  SHARED_GUARD_VEST_MAT,
  updateSharedCrowdRimLight,
} from './sharedMaterials';

interface StaticBatchEntry {
  key: string;
  meshes: THREE.InstancedMesh[];
  outlineBatch: InstancedCadOutlineBatch | null;
  capacity: number;
}

const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scale = new THREE.Vector3(1, 1, 1);
const _tmpColor = new THREE.Color();

const SHOULDER_X = 0.19;
const SHOULDER_Y = 1.35;
const SHOULDER_Z = -0.01;

function prepPart(
  geo: THREE.BufferGeometry,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
  partZone = 2,
  pivX = 0,
  pivY = 0,
  pivZ = 0,
  includePartAttr = true
): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _pos.set(px, py, pz);
  _scale.set(sx, sy, sz);
  _mat4.compose(_pos, _quat, _scale);
  g.applyMatrix4(_mat4);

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
  if (includePartAttr && g.attributes.position) {
    const count = g.attributes.position.count;
    const partArr = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const o = i * 4;
      partArr[o] = partZone;
      partArr[o + 1] = pivX;
      partArr[o + 2] = pivY;
      partArr[o + 3] = pivZ;
    }
    g.setAttribute('aPartInfo', new THREE.BufferAttribute(partArr, 4));
  }
  geo.dispose();
  return g;
}

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 1) return parts[0];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) {
    return new THREE.BoxGeometry(0.1, 0.1, 0.1);
  }
  merged.computeBoundingSphere();
  return merged;
}

function createCurvedCapVisorGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(-0.088, 0.0);
  shape.quadraticCurveTo(0.0, 0.042, 0.088, 0.0);
  shape.bezierCurveTo(0.082, -0.105, 0.046, -0.155, 0.0, -0.158);
  shape.bezierCurveTo(-0.046, -0.155, -0.082, -0.105, -0.088, 0.0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.008,
    bevelEnabled: true,
    bevelSegments: 2,
    steps: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
  });
  geo.rotateX(Math.PI * 0.44);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    pos.setY(i, vy - vx * vx * 1.45);
  }
  geo.computeVertexNormals();
  return geo;
}

function createMaleTorsoLathe(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0.9),
    new THREE.Vector2(0.156, 0.91),
    new THREE.Vector2(0.154, 0.99),
    new THREE.Vector2(0.15, 1.07),
    new THREE.Vector2(0.168, 1.2),
    new THREE.Vector2(0.184, 1.32),
    new THREE.Vector2(0.172, 1.395),
    new THREE.Vector2(0.118, 1.445),
    new THREE.Vector2(0.058, 1.462),
  ];
  return new THREE.LatheGeometry(pts, 16);
}

function createFemaleTorsoLathe(): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0.9),
    new THREE.Vector2(0.15, 0.91),
    new THREE.Vector2(0.132, 0.99),
    new THREE.Vector2(0.122, 1.06),
    new THREE.Vector2(0.148, 1.2),
    new THREE.Vector2(0.156, 1.31),
    new THREE.Vector2(0.146, 1.385),
    new THREE.Vector2(0.1, 1.44),
    new THREE.Vector2(0.052, 1.46),
  ];
  return new THREE.LatheGeometry(pts, 16);
}

function createSculptedPantsLegLathe(radiusScale = 1): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.052 * radiusScale, 0.085),
    new THREE.Vector2(0.056 * radiusScale, 0.14),
    new THREE.Vector2(0.066 * radiusScale, 0.3),
    new THREE.Vector2(0.071 * radiusScale, 0.48),
    new THREE.Vector2(0.08 * radiusScale, 0.66),
    new THREE.Vector2(0.088 * radiusScale, 0.84),
  ];
  return new THREE.LatheGeometry(pts, 12);
}

function appendHandPartsPersonSpace(
  parts: THREE.BufferGeometry[],
  sideSign: -1 | 1,
  hx: number,
  hy: number,
  hz: number,
  rx: number,
  ry: number,
  rz: number
) {
  const zone = sideSign < 0 ? 4 : 5;
  const pivX = sideSign * SHOULDER_X;
  parts.push(
    prepPart(
      new THREE.SphereGeometry(0.032, 8, 6),
      hx,
      hy,
      hz,
      rx,
      ry,
      rz,
      0.85,
      1.22,
      0.58,
      zone,
      pivX,
      SHOULDER_Y,
      SHOULDER_Z
    ),
    prepPart(
      new THREE.CylinderGeometry(0.011, 0.012, 0.042, 6),
      hx + sideSign * 0.022,
      hy + 0.008,
      hz - 0.01,
      rx,
      ry,
      rz - sideSign * 0.52,
      1,
      1,
      1,
      zone,
      pivX,
      SHOULDER_Y,
      SHOULDER_Z
    )
  );
}

type ArmLocalPose = 'down' | 'up' | 'phone' | 'clap' | 'lean_rail';

function appendArticulatedArmPersonSpace(
  parts: THREE.BufferGeometry[],
  sideSign: -1 | 1,
  pose: ArmLocalPose
) {
  const zone = sideSign < 0 ? 4 : 5;
  const sx = sideSign * SHOULDER_X;
  const sy = SHOULDER_Y;
  const sz = SHOULDER_Z;

  // Deltoid shoulder cap
  parts.push(
    prepPart(
      new THREE.SphereGeometry(0.056, 9, 7),
      sx,
      sy - 0.004,
      sz,
      0,
      0,
      0,
      1,
      1,
      1,
      zone,
      sx,
      sy,
      sz
    )
  );

  if (pose === 'down') {
    const outX = sideSign * 0.024;
    // Upper arm + bent elbow sphere + forearm angled slightly forward + cuff + hand
    parts.push(
      prepPart(
        new THREE.CylinderGeometry(0.051, 0.042, 0.27, 9),
        sx + outX * 0.5,
        sy - 0.14,
        sz,
        0,
        0,
        sideSign * 0.09,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.SphereGeometry(0.043, 8, 6),
        sx + outX,
        sy - 0.265,
        sz,
        0,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.CylinderGeometry(0.042, 0.032, 0.25, 9),
        sx + outX,
        sy - 0.365,
        sz - 0.056,
        0.4,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.TorusGeometry(0.033, 0.008, 6, 10),
        sx + outX,
        sy - 0.468,
        sz - 0.1,
        Math.PI / 2 + 0.4,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      )
    );
    appendHandPartsPersonSpace(parts, sideSign, sx + outX, sy - 0.502, sz - 0.114, 0.4, 0, 0);
  } else if (pose === 'up') {
    const flareX = sideSign * 0.038;
    parts.push(
      prepPart(
        new THREE.CylinderGeometry(0.051, 0.042, 0.27, 9),
        sx + flareX * 0.55,
        sy + 0.132,
        sz - 0.028,
        -0.18,
        0,
        -sideSign * 0.14,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.SphereGeometry(0.043, 8, 6),
        sx + flareX,
        sy + 0.258,
        sz - 0.052,
        0,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.CylinderGeometry(0.041, 0.032, 0.24, 9),
        sx + flareX * 0.88,
        sy + 0.37,
        sz - 0.04,
        0.14,
        0,
        sideSign * 0.08,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.TorusGeometry(0.033, 0.008, 6, 10),
        sx + flareX * 0.8,
        sy + 0.468,
        sz - 0.025,
        Math.PI / 2 + 0.14,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      )
    );
    appendHandPartsPersonSpace(
      parts,
      sideSign,
      sx + flareX * 0.78,
      sy + 0.505,
      sz - 0.018,
      0.14,
      0,
      0
    );
  } else if (pose === 'phone') {
    const inX = -sideSign * 0.04;
    parts.push(
      prepPart(
        new THREE.CylinderGeometry(0.05, 0.042, 0.26, 9),
        sx + inX * 0.3,
        sy + 0.072,
        sz - 0.102,
        -0.82,
        0,
        sideSign * 0.12,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.SphereGeometry(0.042, 8, 6),
        sx + inX * 0.65,
        sy + 0.155,
        sz - 0.188,
        0,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.CylinderGeometry(0.041, 0.032, 0.23, 9),
        sx + inX,
        sy + 0.258,
        sz - 0.222,
        -0.24,
        0,
        sideSign * 0.14,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.TorusGeometry(0.033, 0.008, 6, 10),
        sx + inX * 1.1,
        sy + 0.348,
        sz - 0.245,
        Math.PI / 2 - 0.24,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      )
    );
    appendHandPartsPersonSpace(
      parts,
      sideSign,
      sx + inX * 1.15,
      sy + 0.376,
      sz - 0.252,
      -0.24,
      0,
      0
    );
  } else if (pose === 'clap') {
    const inX = -sideSign * 0.09;
    parts.push(
      prepPart(
        new THREE.CylinderGeometry(0.05, 0.042, 0.24, 9),
        sx + inX * 0.35,
        sy - 0.088,
        sz - 0.078,
        -0.68,
        0,
        sideSign * 0.22,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.SphereGeometry(0.042, 8, 6),
        sx + inX * 0.68,
        sy - 0.145,
        sz - 0.142,
        0,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.CylinderGeometry(0.04, 0.031, 0.21, 9),
        sx + inX,
        sy - 0.06,
        sz - 0.225,
        -1.2,
        0,
        sideSign * 0.28,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      )
    );
    appendHandPartsPersonSpace(
      parts,
      sideSign,
      sx + inX * 1.15,
      sy - 0.015,
      sz - 0.322,
      -1.2,
      0,
      0
    );
  } else {
    // 'lean_rail': front-row fan reaching forward and gripping / leaning over the Mojo barricade
    parts.push(
      prepPart(
        new THREE.CylinderGeometry(0.05, 0.042, 0.25, 9),
        sx,
        sy - 0.085,
        sz - 0.105,
        -0.86,
        0,
        -sideSign * 0.08,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.SphereGeometry(0.042, 8, 6),
        sx,
        sy - 0.155,
        sz - 0.198,
        0,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      ),
      prepPart(
        new THREE.CylinderGeometry(0.04, 0.031, 0.24, 9),
        sx,
        sy - 0.21,
        sz - 0.305,
        -1.15,
        0,
        0,
        1,
        1,
        1,
        zone,
        sx,
        sy,
        sz
      )
    );
    appendHandPartsPersonSpace(parts, sideSign, sx, sy - 0.242, sz - 0.415, -1.15, 0, 0);
  }
}

function buildCrowdAnatomyGeometries() {
  // Canonical person height = 1.76m grounded flush at y = 0, facing -Z (toward stage)
  // Every part has aPartInfo = vec4(zone, pivotX, pivotY, pivotZ) for unified GPU kinematics.

  // 0. Grounded Contact Shadow Disc (zone 6)
  const shadowGeo = prepPart(
    new THREE.PlaneGeometry(0.62, 0.62),
    0,
    0.006,
    0,
    -Math.PI / 2,
    0,
    0,
    1,
    1,
    1,
    6,
    0,
    0,
    0
  );

  // 1. Sculpted Sneakers / Shoes (zone 0)
  const shoesGeo = mergeParts([
    prepPart(new THREE.BoxGeometry(0.098, 0.028, 0.16), -0.098, 0.014, 0.0, 0, 0.07, 0, 1, 1, 1, 0),
    prepPart(
      new THREE.SphereGeometry(0.052, 8, 6),
      -0.094,
      0.032,
      -0.082,
      0,
      0.07,
      0,
      0.95,
      0.66,
      1.32,
      0
    ),
    prepPart(new THREE.CylinderGeometry(0.048, 0.052, 0.068, 8), -0.098, 0.062, 0.016, 0, 0.07, 0, 1, 1, 1, 0),
    prepPart(new THREE.BoxGeometry(0.098, 0.028, 0.16), 0.098, 0.014, 0.0, 0, -0.07, 0, 1, 1, 1, 0),
    prepPart(
      new THREE.SphereGeometry(0.052, 8, 6),
      0.094,
      0.032,
      -0.082,
      0,
      -0.07,
      0,
      0.95,
      0.66,
      1.32,
      0
    ),
    prepPart(new THREE.CylinderGeometry(0.048, 0.052, 0.068, 8), 0.098, 0.062, 0.016, 0, -0.07, 0, 1, 1, 1, 0),
  ]);

  // 2a. Male Cargo / Denim Pants (zone 1)
  const pantsMaleGeo = mergeParts([
    prepPart(createSculptedPantsLegLathe(1.03), -0.096, 0, 0.008, 0, 0.05, 0, 0.98, 1, 1.05, 1),
    prepPart(createSculptedPantsLegLathe(1.03), 0.096, 0, 0.008, 0, -0.05, 0, 0.98, 1, 1.05, 1),
    prepPart(new THREE.BoxGeometry(0.03, 0.145, 0.105), -0.166, 0.51, 0.008, 0, 0, 0, 1, 1, 1, 1),
    prepPart(new THREE.BoxGeometry(0.03, 0.145, 0.105), 0.166, 0.51, 0.008, 0, 0, 0, 1, 1, 1, 1),
    prepPart(
      new THREE.CylinderGeometry(0.148, 0.16, 0.175, 12),
      0,
      0.875,
      0.008,
      0,
      0,
      0,
      1.16,
      1,
      0.82,
      1
    ),
    prepPart(
      new THREE.TorusGeometry(0.135, 0.02, 6, 12),
      0,
      0.925,
      0.008,
      Math.PI / 2,
      0,
      0,
      1.18,
      0.84,
      1,
      1
    ),
  ]);

  // 2b. Female Contoured Jeans / Pants (zone 1)
  const pantsFemaleGeo = mergeParts([
    prepPart(createSculptedPantsLegLathe(0.89), -0.088, 0, 0.008, 0, 0.03, 0, 0.94, 1, 1.02, 1),
    prepPart(createSculptedPantsLegLathe(0.89), 0.088, 0, 0.008, 0, -0.03, 0, 0.94, 1, 1.02, 1),
    prepPart(
      new THREE.CylinderGeometry(0.132, 0.156, 0.175, 12),
      0,
      0.875,
      0.008,
      0,
      0,
      0,
      1.12,
      1,
      0.8,
      1
    ),
    prepPart(
      new THREE.TorusGeometry(0.122, 0.018, 6, 12),
      0,
      0.925,
      0.008,
      Math.PI / 2,
      0,
      0,
      1.12,
      0.8,
      1,
      1
    ),
  ]);

  // 3a. Male Broad Streetwear Hoodie / Jacket Torso (zone 2)
  const torsoMaleGeo = mergeParts([
    prepPart(createMaleTorsoLathe(), 0, 0, 0, 0, 0, 0, 1.18, 1, 0.78, 2),
    prepPart(new THREE.SphereGeometry(0.198, 12, 8), 0, 1.385, 0, 0, 0, 0, 1.18, 0.45, 0.68, 2),
    prepPart(new THREE.TorusGeometry(0.098, 0.034, 7, 14), 0, 1.445, 0.026, Math.PI * 0.44, 0, 0, 1, 1, 1, 2),
    prepPart(new THREE.CylinderGeometry(0.164, 0.16, 0.05, 14), 0, 0.92, 0, 0, 0, 0, 1.14, 1, 0.78, 2),
  ]);

  // 3b. Female Contoured Top / Jacket Torso (zone 2)
  const torsoFemaleGeo = mergeParts([
    prepPart(createFemaleTorsoLathe(), 0, 0, 0, 0, 0, 0, 1.12, 1, 0.76, 2),
    prepPart(new THREE.SphereGeometry(0.168, 12, 8), 0, 1.382, 0, 0, 0, 0, 1.16, 0.42, 0.64, 2),
    prepPart(new THREE.TorusGeometry(0.086, 0.028, 7, 14), 0, 1.442, 0.022, Math.PI * 0.44, 0, 0, 1, 1, 1, 2),
    prepPart(new THREE.CylinderGeometry(0.148, 0.146, 0.045, 14), 0, 0.92, 0, 0, 0, 0, 1.1, 1, 0.75, 2),
  ]);

  // 4. Anatomical Human Head + Neck + Jaw + Nose + Ears (zone 3)
  const headGeo = mergeParts([
    prepPart(new THREE.CylinderGeometry(0.048, 0.062, 0.13, 10), 0, 1.495, 0.005, 0, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.SphereGeometry(0.103, 14, 10), 0, 1.642, -0.002, 0, 0, 0, 0.91, 1.06, 0.98, 3),
    prepPart(new THREE.SphereGeometry(0.072, 10, 8), 0, 1.576, -0.028, 0.14, 0, 0, 0.88, 1.05, 0.94, 3),
    prepPart(new THREE.ConeGeometry(0.018, 0.048, 7), 0, 1.622, -0.105, -Math.PI * 0.56, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.SphereGeometry(0.024, 6, 5), -0.095, 1.628, 0.006, 0, 0, 0, 0.48, 1.18, 0.75, 3),
    prepPart(new THREE.SphereGeometry(0.024, 6, 5), 0.095, 1.628, 0.006, 0, 0, 0, 0.48, 1.18, 0.75, 3),
  ]);

  // 5a-g. Headwear & Hair Styles (zone 3)
  const hairShortGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.11, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.66),
      0,
      1.648,
      0.012,
      0.16,
      0,
      0,
      0.95,
      1.04,
      1.03,
      3
    ),
    prepPart(new THREE.CylinderGeometry(0.088, 0.068, 0.095, 10), 0, 1.592, 0.042, 0.2, 0, 0, 1.0, 1, 0.78, 3),
    prepPart(new THREE.SphereGeometry(0.074, 8, 6), 0, 1.698, -0.03, 0, 0, 0, 0.98, 0.64, 0.94, 3),
  ]);

  const hairVolGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.123, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.74),
      0,
      1.652,
      0.018,
      0.12,
      0,
      0,
      1.04,
      1.06,
      1.07,
      3
    ),
    prepPart(new THREE.SphereGeometry(0.086, 9, 6), 0, 1.595, 0.056, 0, 0, 0, 1.04, 0.85, 0.78, 3),
    prepPart(new THREE.SphereGeometry(0.054, 8, 6), 0, 1.746, 0.064, 0, 0, 0, 1, 1, 1, 3),
  ]);

  const hairLongGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.112, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.68),
      0,
      1.655,
      0.012,
      -0.14,
      0,
      0,
      0.98,
      1.06,
      1.04,
      3
    ),
    prepPart(new THREE.CylinderGeometry(0.088, 0.11, 0.24, 10), 0, 1.54, 0.068, 0.12, 0, 0, 1.02, 1, 0.68, 3),
    prepPart(new THREE.SphereGeometry(0.072, 8, 6), 0, 1.43, 0.095, 0, 0, 0, 1.12, 0.85, 0.65, 3),
  ]);

  const capGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.111, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
      0,
      1.658,
      0.0,
      0,
      0,
      0,
      0.95,
      0.95,
      1.03,
      3
    ),
    prepPart(new THREE.CylinderGeometry(0.011, 0.011, 0.012, 7), 0, 1.766, 0.0, 0, 0, 0, 1, 1, 1, 3),
    prepPart(createCurvedCapVisorGeometry(), 0, 1.662, -0.055, 0, 0, 0, 1, 1, 1, 3),
  ]);

  const bucketHatGeo = mergeParts([
    prepPart(new THREE.CylinderGeometry(0.095, 0.112, 0.095, 14), 0, 1.714, 0, 0, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.TorusGeometry(0.106, 0.01, 6, 14), 0, 1.676, 0, Math.PI / 2, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.CylinderGeometry(0.112, 0.175, 0.045, 16, 1, true), 0, 1.656, 0, 0, 0, 0, 1, 1, 1, 3),
  ]);

  const beanieGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.113, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
      0,
      1.662,
      0.005,
      -0.12,
      0,
      0,
      0.96,
      1.16,
      1.03,
      3
    ),
    prepPart(
      new THREE.TorusGeometry(0.104, 0.022, 7, 14),
      0,
      1.655,
      0.002,
      Math.PI * 0.45,
      0,
      0,
      0.96,
      1.03,
      1,
      3
    ),
  ]);

  // Pulled-up Festival Hoodie (cloth material tinted with topColor, drapes cleanly from cranium to collar)
  const hoodieUpGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.126, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.72),
      0,
      1.648,
      0.018,
      0.24,
      0,
      0,
      0.98,
      1.06,
      1.06,
      3
    ),
    prepPart(
      new THREE.CylinderGeometry(0.114, 0.128, 0.18, 12, 1, false, Math.PI * 0.18, Math.PI * 1.64),
      0,
      1.54,
      0.028,
      0.1,
      Math.PI,
      0,
      1.04,
      1,
      1.04,
      3
    ),
  ]);

  const glassesGeo = mergeParts([
    prepPart(new THREE.BoxGeometry(0.068, 0.032, 0.012), -0.044, 1.64, -0.098, 0, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.BoxGeometry(0.068, 0.032, 0.012), 0.044, 1.64, -0.098, 0, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.BoxGeometry(0.024, 0.009, 0.01), 0, 1.646, -0.099, 0, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.BoxGeometry(0.008, 0.009, 0.11), -0.088, 1.642, -0.046, 0, 0, 0, 1, 1, 1, 3),
    prepPart(new THREE.BoxGeometry(0.008, 0.009, 0.11), 0.088, 1.642, -0.046, 0, 0, 0, 1, 1, 1, 3),
  ]);

  // 5h. Hydration Backpack (zone 2)
  const backpackGeo = mergeParts([
    prepPart(new THREE.BoxGeometry(0.24, 0.34, 0.11), 0, 1.19, 0.145, 0.05, 0, 0, 1, 1, 1, 2),
    prepPart(new THREE.BoxGeometry(0.2, 0.16, 0.04), 0, 1.14, 0.205, 0.05, 0, 0, 1, 1, 1, 2),
    prepPart(new THREE.CylinderGeometry(0.04, 0.04, 0.04, 8), -0.075, 1.37, 0.135, 0, 0, 0, 1, 1, 1, 2),
    prepPart(new THREE.BoxGeometry(0.032, 0.24, 0.095), -0.105, 1.305, 0.065, -0.26, 0, 0, 1, 1, 1, 2),
    prepPart(new THREE.BoxGeometry(0.032, 0.24, 0.095), 0.105, 1.305, 0.065, -0.26, 0, 0, 1, 1, 1, 2),
  ]);

  // 6. Articulated Person-Space Arm Pairs (Left = zone 4, Right = zone 5)
  const buildArmCombo = (leftPose: ArmLocalPose, rightPose: ArmLocalPose) => {
    const parts: THREE.BufferGeometry[] = [];
    appendArticulatedArmPersonSpace(parts, -1, leftPose);
    appendArticulatedArmPersonSpace(parts, 1, rightPose);
    return mergeParts(parts);
  };

  const armDownPairGeo = buildArmCombo('down', 'down');
  const armUpPairGeo = buildArmCombo('up', 'up');
  const armClapPairGeo = buildArmCombo('clap', 'clap');
  const armLeanRailPairGeo = buildArmCombo('lean_rail', 'lean_rail');
  const armRaiseRightGeo = buildArmCombo('down', 'up');
  const armRaiseLeftGeo = buildArmCombo('up', 'down');
  const armPhoneRightGeo = buildArmCombo('down', 'phone');
  const armPhoneLeftGeo = buildArmCombo('phone', 'down');

  // Illuminated Smartphones locked to right (zone 5) or left (zone 4) wrist/palm
  const phoneRightGeo = prepPart(
    new THREE.BoxGeometry(0.078, 0.142, 0.012),
    SHOULDER_X - 0.046,
    SHOULDER_Y + 0.415,
    SHOULDER_Z - 0.258,
    -0.16,
    0,
    0,
    1,
    1,
    1,
    5,
    SHOULDER_X,
    SHOULDER_Y,
    SHOULDER_Z
  );
  const phoneLeftGeo = prepPart(
    new THREE.BoxGeometry(0.078, 0.142, 0.012),
    -SHOULDER_X + 0.046,
    SHOULDER_Y + 0.415,
    SHOULDER_Z - 0.258,
    -0.16,
    0,
    0,
    1,
    1,
    1,
    4,
    -SHOULDER_X,
    SHOULDER_Y,
    SHOULDER_Z
  );

  // Reactive LED Wristbands locked to raised/phone forearm cuffs
  const wristbandUpRightGeo = prepPart(
    new THREE.CylinderGeometry(0.036, 0.034, 0.032, 10),
    SHOULDER_X + 0.03,
    SHOULDER_Y + 0.415,
    SHOULDER_Z - 0.032,
    0.14,
    0,
    0,
    1,
    1,
    1,
    5,
    SHOULDER_X,
    SHOULDER_Y,
    SHOULDER_Z
  );
  const wristbandUpLeftGeo = prepPart(
    new THREE.CylinderGeometry(0.036, 0.034, 0.032, 10),
    -SHOULDER_X - 0.03,
    SHOULDER_Y + 0.415,
    SHOULDER_Z - 0.032,
    0.14,
    0,
    0,
    1,
    1,
    1,
    4,
    -SHOULDER_X,
    SHOULDER_Y,
    SHOULDER_Z
  );
  const wristbandPhoneRightGeo = prepPart(
    new THREE.CylinderGeometry(0.035, 0.033, 0.032, 10),
    SHOULDER_X - 0.044,
    SHOULDER_Y + 0.305,
    SHOULDER_Z - 0.232,
    -0.28,
    0,
    0,
    1,
    1,
    1,
    5,
    SHOULDER_X,
    SHOULDER_Y,
    SHOULDER_Z
  );
  const wristbandPhoneLeftGeo = prepPart(
    new THREE.CylinderGeometry(0.035, 0.033, 0.032, 10),
    -SHOULDER_X + 0.044,
    SHOULDER_Y + 0.305,
    SHOULDER_Z - 0.232,
    -0.28,
    0,
    0,
    1,
    1,
    1,
    4,
    -SHOULDER_X,
    SHOULDER_Y,
    SHOULDER_Z
  );

  // 7. Security Pit Personnel Geometries (standing alert facing -Z local -> rotated +PI to face crowd)
  const guardShadowGeo = prepPart(
    new THREE.PlaneGeometry(0.68, 0.68),
    0,
    0.007,
    0,
    -Math.PI / 2,
    0,
    0,
    1,
    1,
    1,
    6,
    0,
    0,
    0
  );

  const guardUniformGeo = mergeParts([
    // Boots
    prepPart(new THREE.BoxGeometry(0.11, 0.045, 0.22), -0.108, 0.023, -0.02, 0, 0.06, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.BoxGeometry(0.11, 0.045, 0.22), 0.108, 0.023, -0.02, 0, -0.06, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.056, 0.06, 0.12, 9), -0.108, 0.09, 0.005, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.056, 0.06, 0.12, 9), 0.108, 0.09, 0.005, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    // Tactical trousers + pelvis + belt
    prepPart(createSculptedPantsLegLathe(1.08), -0.106, 0, 0.006, 0, 0.04, 0, 1.0, 1, 1.05, 2, 0, 0, 0, false),
    prepPart(createSculptedPantsLegLathe(1.08), 0.106, 0, 0.006, 0, -0.04, 0, 1.0, 1, 1.05, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.158, 0.17, 0.18, 12), 0, 0.875, 0.006, 0, 0, 0, 1.18, 1, 0.84, 2, 0, 0, 0, false),
    // Dark long-sleeve uniform shirt & collar
    prepPart(createMaleTorsoLathe(), 0, 0, 0, 0, 0, 0, 1.22, 1, 0.82, 2, 0, 0, 0, false),
    prepPart(new THREE.SphereGeometry(0.205, 11, 8), 0, 1.388, 0, 0, 0, 0, 1.2, 0.46, 0.72, 2, 0, 0, 0, false),
    // Tactical Radio on left chest shoulder
    prepPart(new THREE.BoxGeometry(0.042, 0.095, 0.028), -0.13, 1.29, -0.15, 0.08, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.005, 0.006, 0.12, 6), -0.14, 1.38, -0.15, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    // Authoritative folded / alert front arms
    prepPart(new THREE.SphereGeometry(0.058, 8, 6), -0.205, 1.35, -0.01, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.SphereGeometry(0.058, 8, 6), 0.205, 1.35, -0.01, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.052, 0.043, 0.25, 9), -0.208, 1.24, -0.06, -0.45, 0, 0.16, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.052, 0.043, 0.25, 9), 0.208, 1.24, -0.06, -0.45, 0, -0.16, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.043, 0.034, 0.23, 9), -0.11, 1.09, -0.165, -0.78, 0.55, 0.92, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.043, 0.034, 0.23, 9), 0.11, 1.09, -0.165, -0.78, -0.55, -0.92, 1, 1, 1, 2, 0, 0, 0, false),
  ]);

  // High-Visibility Neon Safety Vest shell over chest, back & shoulders
  const guardVestGeo = mergeParts([
    prepPart(new THREE.CylinderGeometry(0.206, 0.186, 0.43, 16), 0, 1.155, 0, 0, 0, 0, 1.22, 1, 0.87, 2, 0, 0, 0, false),
    prepPart(new THREE.BoxGeometry(0.082, 0.046, 0.25), -0.12, 1.392, 0.0, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.BoxGeometry(0.082, 0.046, 0.25), 0.12, 1.392, 0.0, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
  ]);

  // Reflective Silver Vest Stripes + Belt Buckle + Badge Highlights
  const guardReflectiveGeo = mergeParts([
    // Horizontal lower & upper chest/back wrap bands
    prepPart(new THREE.CylinderGeometry(0.209, 0.207, 0.028, 16, 1, true), 0, 1.01, 0, 0, 0, 0, 1.23, 1, 0.885, 2, 0, 0, 0, false),
    prepPart(new THREE.CylinderGeometry(0.212, 0.21, 0.028, 16, 1, true), 0, 1.12, 0, 0, 0, 0, 1.23, 1, 0.885, 2, 0, 0, 0, false),
    // Vertical shoulder reflective strips front & back
    prepPart(new THREE.BoxGeometry(0.028, 0.27, 0.325), -0.122, 1.255, 0, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    prepPart(new THREE.BoxGeometry(0.028, 0.27, 0.325), 0.122, 1.255, 0, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
    // Duty belt buckle
    prepPart(new THREE.BoxGeometry(0.072, 0.048, 0.024), 0, 0.925, -0.15, 0, 0, 0, 1, 1, 1, 2, 0, 0, 0, false),
  ]);

  const guardHeadGeo = mergeParts([
    prepPart(new THREE.CylinderGeometry(0.052, 0.066, 0.13, 10), 0, 1.495, 0.005, 0, 0, 0, 1, 1, 1, 3, 0, 0, 0, false),
    prepPart(new THREE.SphereGeometry(0.105, 14, 10), 0, 1.644, -0.002, 0, 0, 0, 0.92, 1.06, 0.98, 3, 0, 0, 0, false),
    prepPart(new THREE.SphereGeometry(0.074, 10, 8), 0, 1.578, -0.028, 0.14, 0, 0, 0.9, 1.05, 0.95, 3, 0, 0, 0, false),
    prepPart(new THREE.ConeGeometry(0.018, 0.048, 7), 0, 1.622, -0.107, -Math.PI * 0.56, 0, 0, 1, 1, 1, 3, 0, 0, 0, false),
    prepPart(new THREE.SphereGeometry(0.024, 6, 5), -0.097, 1.63, 0.006, 0, 0, 0, 0.48, 1.18, 0.75, 3, 0, 0, 0, false),
    prepPart(new THREE.SphereGeometry(0.024, 6, 5), 0.097, 1.63, 0.006, 0, 0, 0, 0.48, 1.18, 0.75, 3, 0, 0, 0, false),
  ]);

  const guardCapGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.114, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
      0,
      1.662,
      0.0,
      0,
      0,
      0,
      0.95,
      0.95,
      1.03,
      3,
      0,
      0,
      0,
      false
    ),
    prepPart(createCurvedCapVisorGeometry(), 0, 1.665, -0.056, 0, 0, 0, 1, 1, 1, 3, 0, 0, 0, false),
  ]);

  const guardHairGeo = mergeParts([
    prepPart(
      new THREE.SphereGeometry(0.111, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.64),
      0,
      1.652,
      0.012,
      0.16,
      0,
      0,
      0.96,
      1.04,
      1.03,
      3,
      0,
      0,
      0,
      false
    ),
    prepPart(new THREE.CylinderGeometry(0.09, 0.07, 0.095, 10), 0, 1.594, 0.042, 0.2, 0, 0, 1.0, 1, 0.78, 3, 0, 0, 0, false),
  ]);

  return {
    shadowGeo,
    shoesGeo,
    pantsMaleGeo,
    pantsFemaleGeo,
    torsoMaleGeo,
    torsoFemaleGeo,
    headGeo,
    hairShortGeo,
    hairVolGeo,
    hairLongGeo,
    capGeo,
    bucketHatGeo,
    beanieGeo,
    hoodieUpGeo,
    glassesGeo,
    backpackGeo,
    armDownPairGeo,
    armUpPairGeo,
    armClapPairGeo,
    armLeanRailPairGeo,
    armRaiseRightGeo,
    armRaiseLeftGeo,
    armPhoneRightGeo,
    armPhoneLeftGeo,
    phoneRightGeo,
    phoneLeftGeo,
    wristbandUpRightGeo,
    wristbandUpLeftGeo,
    wristbandPhoneRightGeo,
    wristbandPhoneLeftGeo,
    guardShadowGeo,
    guardUniformGeo,
    guardVestGeo,
    guardReflectiveGeo,
    guardHeadGeo,
    guardCapGeo,
    guardHairGeo,
  };
}

function getPoseIntensity(p: WorldCrowdPersonSeed): number {
  switch (p.poseMode) {
    case 'jump':
      return 1.0;
    case 'lean_rail':
      return 0.88;
    case 'raise_both':
      return 0.8;
    case 'raise_one':
      return 0.64;
    case 'clap':
      return 0.56;
    case 'phone':
      return 0.42;
    default:
      return 0.26;
  }
}

export interface InstancedStageBatcher {
  syncBlocks: (blocks: VoxelBlock[]) => void;
  setShadowsEnabled: (enabled: boolean) => void;
  updateCrowd: (
    wallNow: number,
    consoleState: ConsoleState,
    primaryColor: THREE.Color,
    secondaryColor: THREE.Color,
    audioBass?: number,
    audioBeatPulse?: number
  ) => void;
  dispose: () => void;
}

export interface InstancedStageBatcherOptions {
  crowdDensityRatio?: number;
}

export function createInstancedStageBatcher(
  scene: THREE.Scene,
  options?: InstancedStageBatcherOptions
): InstancedStageBatcher {
  const crowdDensityRatio = Math.max(0.25, Math.min(1, options?.crowdDensityRatio ?? 1));
  const staticGroup = new THREE.Group();
  staticGroup.name = 'instanced-static-stage-batches';
  scene.add(staticGroup);

  const crowdGroup = new THREE.Group();
  crowdGroup.name = 'instanced-crowd-system';
  scene.add(crowdGroup);

  const securityGroup = new THREE.Group();
  securityGroup.name = 'instanced-security-pit-system';
  scene.add(securityGroup);

  const staticBatches = new Map<string, StaticBatchEntry>();
  const geos = buildCrowdAnatomyGeometries();

  let crowdMeshes: THREE.InstancedMesh[] = [];
  let crowdGeomClones: THREE.BufferGeometry[] = [];
  let securityMeshes: THREE.InstancedMesh[] = [];

  let activeCrowdCount = 0;
  let crowdSignature = '';
  let shadowsEnabled = false;

  const disposeStaticBatch = (entry: StaticBatchEntry) => {
    for (const m of entry.meshes) {
      staticGroup.remove(m);
      m.dispose();
    }
    if (entry.outlineBatch) {
      staticGroup.remove(entry.outlineBatch.lines);
      entry.outlineBatch.dispose();
    }
  };

  const disposeCrowdAndGuardMeshes = () => {
    for (const inst of crowdMeshes) {
      crowdGroup.remove(inst);
      inst.dispose();
    }
    crowdMeshes = [];
    for (const g of crowdGeomClones) {
      g.dispose();
    }
    crowdGeomClones = [];
    for (const inst of securityMeshes) {
      securityGroup.remove(inst);
      inst.dispose();
    }
    securityMeshes = [];
    activeCrowdCount = 0;
  };

  const syncStaticBlocks = (blocks: VoxelBlock[]) => {
    const grouped = new Map<string, VoxelBlock[]>();

    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (!isBatchedStaticBlockType(b.type)) continue;
      const key = getBatchKeyForBlock(b);
      if (!key) continue;
      let list = grouped.get(key);
      if (!list) {
        list = [];
        grouped.set(key, list);
      }
      list.push(b);
    }

    for (const [key, entry] of staticBatches.entries()) {
      if (!grouped.has(key)) {
        disposeStaticBatch(entry);
        staticBatches.delete(key);
      }
    }

    for (const [key, list] of grouped.entries()) {
      const tmpl = getOrBuildBatchedTemplate(list[0]);
      if (!tmpl || tmpl.layers.length === 0) continue;

      const count = list.length;
      let entry = staticBatches.get(key);

      if (
        !entry ||
        entry.capacity < count ||
        (entry.capacity > 12 && count <= Math.floor(entry.capacity * 0.35))
      ) {
        if (entry) disposeStaticBatch(entry);
        const cap = Math.max(count, 4);
        const meshes: THREE.InstancedMesh[] = [];
        for (let l = 0; l < tmpl.layers.length; l++) {
          const layer = tmpl.layers[l];
          const im = new THREE.InstancedMesh(layer.geometry, layer.material, cap);
          im.frustumCulled = false;
          im.castShadow = shadowsEnabled;
          im.receiveShadow = shadowsEnabled;
          staticGroup.add(im);
          meshes.push(im);
        }
        let outlineBatch: InstancedCadOutlineBatch | null = null;
        if (tmpl.outlineGeometry) {
          outlineBatch = createInstancedCadOutlineBatch(tmpl.outlineGeometry, cap);
          staticGroup.add(outlineBatch.lines);
        }
        entry = { key, meshes, outlineBatch, capacity: cap };
        staticBatches.set(key, entry);
      }

      _scale.set(1, 1, 1);
      for (let i = 0; i < count; i++) {
        const b = list[i];
        _pos.set(b.gx, b.gy, b.gz);
        _euler.set(b.rotX ?? 0, b.rotY, b.rotZ ?? 0, 'YXZ');
        _quat.setFromEuler(_euler);
        _mat4.compose(_pos, _quat, _scale);
        for (let l = 0; l < entry.meshes.length; l++) {
          entry.meshes[l].setMatrixAt(i, _mat4);
        }
        entry.outlineBatch?.setMatrixAt(i, _mat4);
      }

      for (let l = 0; l < entry.meshes.length; l++) {
        const im = entry.meshes[l];
        im.count = count;
        im.instanceMatrix.needsUpdate = true;
      }
      entry.outlineBatch?.setCount(count);
    }
  };

  const makeGpuCrowdInst = (
    baseGeo: THREE.BufferGeometry,
    mat: THREE.Material,
    people: WorldCrowdPersonSeed[],
    colorSelector?: (p: WorldCrowdPersonSeed, index: number) => number
  ): THREE.InstancedMesh | null => {
    const count = people.length;
    if (count <= 0) return null;

    // Shallow-clone geometry so per-mesh InstancedBufferAttribute aCrowdAnim never collides across subsets
    const instGeo = baseGeo.clone();
    crowdGeomClones.push(instGeo);

    const animArr = new Float32Array(count * 4);
    const im = new THREE.InstancedMesh(instGeo, mat, count);
    im.frustumCulled = false;
    im.castShadow = shadowsEnabled;
    im.receiveShadow = shadowsEnabled;

    for (let i = 0; i < count; i++) {
      const p = people[i];
      _pos.set(p.wx, p.wy, p.wz);
      _euler.set(0, p.worldYaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(p.scaleXZ, p.scaleY, p.scaleXZ);
      _mat4.compose(_pos, _quat, _scale);
      im.setMatrixAt(i, _mat4);

      if (colorSelector) {
        im.setColorAt(i, _tmpColor.setHex(colorSelector(p, i)));
      }

      const o = i * 4;
      animArr[o] = p.phase;
      animArr[o + 1] = p.swaySpeed;
      animArr[o + 2] = getPoseIntensity(p);
      animArr[o + 3] = p.isFrontRow ? 1.0 : 0.0;
    }

    instGeo.setAttribute('aCrowdAnim', new THREE.InstancedBufferAttribute(animArr, 4));
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;

    crowdGroup.add(im);
    crowdMeshes.push(im);
    return im;
  };

  const buildSecurityGuardMeshes = (guards: SecurityGuardSeed[]) => {
    if (guards.length === 0) return;
    const count = guards.length;

    const addGuardLayer = (
      geo: THREE.BufferGeometry,
      mat: THREE.Material,
      subset: SecurityGuardSeed[],
      colorFn?: (g: SecurityGuardSeed) => number
    ) => {
      if (subset.length === 0) return;
      const im = new THREE.InstancedMesh(geo, mat, subset.length);
      im.frustumCulled = false;
      im.castShadow = shadowsEnabled;
      im.receiveShadow = shadowsEnabled;
      for (let i = 0; i < subset.length; i++) {
        const g = subset[i];
        _pos.set(g.wx, g.wy, g.wz);
        _euler.set(0, g.worldYaw, 0);
        _quat.setFromEuler(_euler);
        _scale.set(g.scaleXZ, g.scaleY, g.scaleXZ);
        _mat4.compose(_pos, _quat, _scale);
        im.setMatrixAt(i, _mat4);
        if (colorFn) {
          im.setColorAt(i, _tmpColor.setHex(colorFn(g)));
        }
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      securityGroup.add(im);
      securityMeshes.push(im);
    };

    const guardShadows = guards.map((g) => ({
      ...g,
      scaleY: 1,
    }));
    // Use crowd shadow shader-safe geometry by setting zero aCrowdAnim via makeGpuCrowdInst for guard shadow
    const shadowClone = geos.guardShadowGeo.clone();
    crowdGeomClones.push(shadowClone);
    const guardAnimArr = new Float32Array(count * 4);
    const shadowIm = new THREE.InstancedMesh(shadowClone, SHARED_CROWD_SHADOW_MAT, count);
    shadowIm.frustumCulled = false;
    for (let i = 0; i < count; i++) {
      const g = guardShadows[i];
      _pos.set(g.wx, g.wy, g.wz);
      _euler.set(0, g.worldYaw, 0);
      _quat.setFromEuler(_euler);
      _scale.set(g.scaleXZ, 1, g.scaleXZ);
      _mat4.compose(_pos, _quat, _scale);
      shadowIm.setMatrixAt(i, _mat4);
    }
    shadowClone.setAttribute('aCrowdAnim', new THREE.InstancedBufferAttribute(guardAnimArr, 4));
    shadowIm.instanceMatrix.needsUpdate = true;
    securityGroup.add(shadowIm);
    securityMeshes.push(shadowIm);

    addGuardLayer(geos.guardUniformGeo, SHARED_GUARD_UNIFORM_MAT, guards);
    addGuardLayer(geos.guardVestGeo, SHARED_GUARD_VEST_MAT, guards);
    addGuardLayer(geos.guardReflectiveGeo, SHARED_GUARD_REFLECTIVE_MAT, guards);
    addGuardLayer(geos.guardHeadGeo, SHARED_GUARD_SKIN_MAT, guards, (g) => g.skinColor);

    const cappedGuards = guards.filter((g) => g.hasCap);
    const uncappedGuards = guards.filter((g) => !g.hasCap);
    addGuardLayer(geos.guardCapGeo, SHARED_GUARD_UNIFORM_MAT, cappedGuards);
    addGuardLayer(geos.guardHairGeo, SHARED_GUARD_HAIR_MAT, uncappedGuards, (g) => g.hairColor);
  };

  const syncCrowdBlocks = (blocks: VoxelBlock[]) => {
    // Signature covers crowd blocks, barriers, stage & floor hardware that constrain pit/crowd layout
    let sig = '';
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (
        b.type === 'crowd_small' ||
        b.type === 'crowd_row' ||
        b.type === 'crowd_large' ||
        b.type === 'mojo_barrier' ||
        b.type === 'foh_booth' ||
        (b.gy < 2.2 &&
          (b.type === 'stage_block' ||
            b.type === 'subwoofer' ||
            b.type === 'rig_concrete_ballast' ||
            b.type === 'rig_water_ballast'))
      ) {
        sig += `${b.type[0]}${b.gx.toFixed(1)},${b.gy.toFixed(1)},${b.gz.toFixed(1)},${b.rotY.toFixed(2)};`;
      }
    }
    if (sig === crowdSignature) return;
    crowdSignature = sig;

    disposeCrowdAndGuardMeshes();

    const layout = generateArenaCrowdAndPitLayout(blocks);
    buildSecurityGuardMeshes(layout.securityGuards);

    const allPeople = layout.crowdPeople;
    const people =
      crowdDensityRatio >= 0.99
        ? allPeople
        : allPeople.filter((_p, idx) => {
            const prev = Math.floor(idx * crowdDensityRatio);
            const next = Math.floor((idx + 1) * crowdDensityRatio);
            return next > prev;
          });
    activeCrowdCount = people.length;
    if (people.length === 0) return;

    // 1. Universal parts across all crowd people
    makeGpuCrowdInst(geos.shadowGeo, SHARED_CROWD_SHADOW_MAT, people);
    makeGpuCrowdInst(geos.shoesGeo, SHARED_CROWD_SHOE_MAT, people, (p) => p.shoeColor);
    makeGpuCrowdInst(geos.headGeo, SHARED_CROWD_SKIN_MAT, people, (p) => p.skinColor);

    // 2. Gender-tailored pants & torsos
    const malePeople = people.filter((p) => p.gender === 'male');
    const femalePeople = people.filter((p) => p.gender === 'female');
    makeGpuCrowdInst(geos.pantsMaleGeo, SHARED_CROWD_PANTS_MAT, malePeople, (p) => p.pantsColor);
    makeGpuCrowdInst(geos.pantsFemaleGeo, SHARED_CROWD_PANTS_MAT, femalePeople, (p) => p.pantsColor);
    makeGpuCrowdInst(geos.torsoMaleGeo, SHARED_CROWD_CLOTH_MAT, malePeople, (p) => p.topColor);
    makeGpuCrowdInst(geos.torsoFemaleGeo, SHARED_CROWD_CLOTH_MAT, femalePeople, (p) => p.topColor);

    // 3. Hair, Hats, Pulled-Up Hoodies, Sunglasses & Backpacks
    const hairShort = people.filter((p) => p.headwear === 'hair_short');
    const hairVol = people.filter((p) => p.headwear === 'hair_vol');
    const hairLong = people.filter((p) => p.headwear === 'hair_long');
    const cap = people.filter((p) => p.headwear === 'cap');
    const bucketHat = people.filter((p) => p.headwear === 'bucket_hat');
    const beanie = people.filter((p) => p.headwear === 'beanie');
    const hoodieUp = people.filter((p) => p.headwear === 'hoodie_up');
    const glasses = people.filter((p) => p.hasGlasses);
    const backpacks = people.filter((p) => p.hasBackpack);

    makeGpuCrowdInst(geos.hairShortGeo, SHARED_CROWD_HAIR_MAT, hairShort, (p) => p.hairColor);
    makeGpuCrowdInst(geos.hairVolGeo, SHARED_CROWD_HAIR_MAT, hairVol, (p) => p.hairColor);
    makeGpuCrowdInst(geos.hairLongGeo, SHARED_CROWD_HAIR_MAT, hairLong, (p) => p.hairColor);
    makeGpuCrowdInst(geos.capGeo, SHARED_CROWD_HAIR_MAT, cap, (p) => p.hairColor);
    makeGpuCrowdInst(geos.bucketHatGeo, SHARED_CROWD_HAIR_MAT, bucketHat, (p) => p.hairColor);
    makeGpuCrowdInst(geos.beanieGeo, SHARED_CROWD_HAIR_MAT, beanie, (p) => p.hairColor);
    makeGpuCrowdInst(geos.hoodieUpGeo, SHARED_CROWD_CLOTH_MAT, hoodieUp, (p) => p.topColor);
    makeGpuCrowdInst(geos.glassesGeo, SHARED_CROWD_GLASSES_MAT, glasses);
    makeGpuCrowdInst(geos.backpackGeo, SHARED_CROWD_PANTS_MAT, backpacks, (_p, idx) =>
      idx % 3 === 0 ? 0x161b22 : idx % 3 === 1 ? 0x2a3126 : 0x3b2824
    );

    // 4. Articulated Arm Poses + Locked Phones & Reactive LED Wristbands
    const armDown = people.filter((p) => p.poseMode === 'nod');
    const armUp = people.filter((p) => p.poseMode === 'raise_both' || p.poseMode === 'jump');
    const armClap = people.filter((p) => p.poseMode === 'clap');
    const armLeanRail = people.filter((p) => p.poseMode === 'lean_rail');
    const armRaiseR = people.filter((p) => p.poseMode === 'raise_one' && p.isRightArm);
    const armRaiseL = people.filter((p) => p.poseMode === 'raise_one' && !p.isRightArm);
    const armPhoneR = people.filter((p) => p.poseMode === 'phone' && p.isRightArm);
    const armPhoneL = people.filter((p) => p.poseMode === 'phone' && !p.isRightArm);

    makeGpuCrowdInst(geos.armDownPairGeo, SHARED_CROWD_CLOTH_MAT, armDown, (p) => p.topColor);
    makeGpuCrowdInst(geos.armUpPairGeo, SHARED_CROWD_CLOTH_MAT, armUp, (p) => p.topColor);
    makeGpuCrowdInst(geos.armClapPairGeo, SHARED_CROWD_CLOTH_MAT, armClap, (p) => p.topColor);
    makeGpuCrowdInst(geos.armLeanRailPairGeo, SHARED_CROWD_CLOTH_MAT, armLeanRail, (p) => p.topColor);
    makeGpuCrowdInst(geos.armRaiseRightGeo, SHARED_CROWD_CLOTH_MAT, armRaiseR, (p) => p.topColor);
    makeGpuCrowdInst(geos.armRaiseLeftGeo, SHARED_CROWD_CLOTH_MAT, armRaiseL, (p) => p.topColor);
    makeGpuCrowdInst(geos.armPhoneRightGeo, SHARED_CROWD_CLOTH_MAT, armPhoneR, (p) => p.topColor);
    makeGpuCrowdInst(geos.armPhoneLeftGeo, SHARED_CROWD_CLOTH_MAT, armPhoneL, (p) => p.topColor);

    makeGpuCrowdInst(geos.phoneRightGeo, SHARED_CROWD_PHONE_MAT, armPhoneR);
    makeGpuCrowdInst(geos.phoneLeftGeo, SHARED_CROWD_PHONE_MAT, armPhoneL);

    const wbUpR = armUp.filter((p) => p.hasWristband && p.isRightArm).concat(
      armRaiseR.filter((p) => p.hasWristband)
    );
    const wbUpL = armUp.filter((p) => p.hasWristband && !p.isRightArm).concat(
      armRaiseL.filter((p) => p.hasWristband)
    );
    const wbPhoneR = armPhoneR.filter((p) => p.hasWristband);
    const wbPhoneL = armPhoneL.filter((p) => p.hasWristband);

    makeGpuCrowdInst(geos.wristbandUpRightGeo, SHARED_CROWD_WRISTBAND_MAT, wbUpR, (p) => p.wristbandColor);
    makeGpuCrowdInst(geos.wristbandUpLeftGeo, SHARED_CROWD_WRISTBAND_MAT, wbUpL, (p) => p.wristbandColor);
    makeGpuCrowdInst(geos.wristbandPhoneRightGeo, SHARED_CROWD_WRISTBAND_MAT, wbPhoneR, (p) => p.wristbandColor);
    makeGpuCrowdInst(geos.wristbandPhoneLeftGeo, SHARED_CROWD_WRISTBAND_MAT, wbPhoneL, (p) => p.wristbandColor);
  };

  return {
    syncBlocks(blocks: VoxelBlock[]) {
      syncStaticBlocks(blocks);
      syncCrowdBlocks(blocks);
    },
    updateCrowd(
      wallNow: number,
      consoleState: ConsoleState,
      primaryColor: THREE.Color,
      secondaryColor: THREE.Color,
      audioBass = 0,
      audioBeatPulse = 0
    ) {
      if (activeCrowdCount === 0 && securityMeshes.length === 0) return;
      // 100% O(1) GPU uniform update: vertex shader drives all 2,240+ skeletal poses & rims cleanly at 60fps
      updateSharedCrowdRimLight(
        consoleState,
        primaryColor,
        secondaryColor,
        wallNow,
        audioBass,
        audioBeatPulse
      );
    },
    setShadowsEnabled(enabled: boolean) {
      if (shadowsEnabled === enabled) return;
      shadowsEnabled = enabled;
      for (const entry of staticBatches.values()) {
        for (let i = 0; i < entry.meshes.length; i++) {
          entry.meshes[i].castShadow = enabled;
          entry.meshes[i].receiveShadow = enabled;
        }
      }
      for (const im of crowdMeshes) {
        im.castShadow = enabled;
        im.receiveShadow = enabled;
      }
      for (const im of securityMeshes) {
        im.castShadow = enabled;
        im.receiveShadow = enabled;
      }
    },
    dispose() {
      for (const entry of staticBatches.values()) {
        disposeStaticBatch(entry);
      }
      staticBatches.clear();
      disposeCrowdAndGuardMeshes();
      for (const g of Object.values(geos)) {
        g.dispose();
      }
      scene.remove(staticGroup);
      scene.remove(crowdGroup);
      scene.remove(securityGroup);
    },
  };
}
