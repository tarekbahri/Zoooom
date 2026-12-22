import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { isExpandedTrussType, type BlockType, type VoxelBlock } from '../types/stage';
import { buildExpandedTrussTemplate } from './trussExpansion';
import { buildMergedOutlineGeometry } from './cadOutlines';
import {
  SHARED_ALUMINUM_TRUSS_MAT,
  SHARED_BRASS_MAT,
  SHARED_BRUSHED_ALU_MAT,
  SHARED_CANOPY_DARK_MAT,
  SHARED_CANOPY_WHITE_MAT,
  SHARED_COPPER_CABLE_MAT,
  SHARED_DARK_MAT,
  SHARED_HEATSINK_MAT,
  SHARED_HEX_GRILLE_MAT,
  SHARED_MOJO_ALU_MAT,
  SHARED_MOJO_PIN_MAT,
  SHARED_MOJO_TREAD_MAT,
  SHARED_ORANGE_CASTER_MAT,
  SHARED_POLYUREA_MAT,
  SHARED_POWDER_COAT_MAT,
  SHARED_SPEAKER_LED_MAT,
  SHARED_STAGE_DECK_MAT,
  SHARED_STEEL_MAT,
  SHARED_TOURING_RED_MAT,
} from './sharedMaterials';

export interface BatchedLayerTemplate {
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
}

export interface BatchedBlockTemplate {
  key: string;
  layers: BatchedLayerTemplate[];
  outlineGeometry?: THREE.BufferGeometry | null;
  localBox: THREE.Box3;
  hitCenter: [number, number, number];
  boxW: number;
  boxH: number;
  boxD: number;
}

const templateCache = new Map<string, BatchedBlockTemplate>();

const _up = new THREE.Vector3(0, 1, 0);
const _dir = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _uAxis = new THREE.Vector3();
const _vAxis = new THREE.Vector3();
const _ref = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _mat4 = new THREE.Matrix4();
const _euler = new THREE.Euler();
const _scaleVec = new THREE.Vector3(1, 1, 1);

const _p0 = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _cA = new THREE.Vector3();
const _cB = new THREE.Vector3();
const _cC = new THREE.Vector3();
const _cD = new THREE.Vector3();

function prepareGeo(geo: THREE.BufferGeometry, matrix?: THREE.Matrix4): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (matrix) g.applyMatrix4(matrix);
  for (const attrName of Object.keys(g.attributes)) {
    if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
      g.deleteAttribute(attrName);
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
  return g;
}

function mergeList(geos: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (geos.length === 0) return null;
  if (geos.length === 1) return geos[0];
  const merged = mergeGeometries(geos, false);
  for (const g of geos) g.dispose();
  return merged;
}

function pushTransformedBox(
  list: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const geo = new THREE.BoxGeometry(w, h, d);
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _mid.set(px, py, pz);
  _mat4.compose(_mid, _quat, _scaleVec);
  list.push(prepareGeo(geo, _mat4));
}

function pushTransformedCyl(
  list: THREE.BufferGeometry[],
  rTop: number,
  rBot: number,
  len: number,
  segs: number,
  px = 0,
  py = 0,
  pz = 0,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, segs);
  _euler.set(rx, ry, rz);
  _quat.setFromEuler(_euler);
  _mid.set(px, py, pz);
  _mat4.compose(_mid, _quat, _scaleVec);
  list.push(prepareGeo(geo, _mat4));
}

function pushStrut(
  list: THREE.BufferGeometry[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  radialSegments = 7
) {
  _dir.copy(b).sub(a);
  const len = _dir.length();
  if (len < 0.005) return;
  _dir.divideScalar(len);
  _mid.copy(a).add(b).multiplyScalar(0.5);
  _quat.setFromUnitVectors(_up, _dir);
  _mat4.compose(_mid, _quat, _scaleVec);
  const geo = new THREE.CylinderGeometry(radius, radius, len, radialSegments);
  list.push(prepareGeo(geo, _mat4));
}

function pushOpenBoxTrussSpan(
  list: THREE.BufferGeometry[],
  pStart: THREE.Vector3,
  pEnd: THREE.Vector3,
  halfWidth: number,
  bays: number,
  chordRadius = 0.032,
  braceRadius = 0.014
) {
  _dir.copy(pEnd).sub(pStart);
  const totalLen = _dir.length();
  if (totalLen < 0.01) return;
  _dir.divideScalar(totalLen);

  if (Math.abs(_dir.y) > 0.92) {
    _ref.set(0, 0, 1);
  } else {
    _ref.set(0, 1, 0);
  }
  _uAxis.crossVectors(_dir, _ref).normalize();
  _vAxis.crossVectors(_dir, _uAxis).normalize();

  const signs: Array<[number, number]> = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];

  for (const [su, sv] of signs) {
    _cA.copy(pStart).addScaledVector(_uAxis, su * halfWidth).addScaledVector(_vAxis, sv * halfWidth);
    _cB.copy(pEnd).addScaledVector(_uAxis, su * halfWidth).addScaledVector(_vAxis, sv * halfWidth);
    pushStrut(list, _cA, _cB, chordRadius, 8);
  }

  const safeBays = Math.max(1, bays);
  for (let b = 0; b <= safeBays; b++) {
    const t0 = b / safeBays;
    _p0.copy(pStart).lerp(pEnd, t0);

    if (b === 0 || b === safeBays) {
      for (let f = 0; f < 4; f++) {
        const [su0, sv0] = signs[f];
        const [su1, sv1] = signs[(f + 1) % 4];
        _cA.copy(_p0).addScaledVector(_uAxis, su0 * halfWidth).addScaledVector(_vAxis, sv0 * halfWidth);
        _cB.copy(_p0).addScaledVector(_uAxis, su1 * halfWidth).addScaledVector(_vAxis, sv1 * halfWidth);
        pushStrut(list, _cA, _cB, braceRadius * 1.25, 6);
      }
    }

    if (b < safeBays) {
      const t1 = (b + 1) / safeBays;
      _p1.copy(pStart).lerp(pEnd, t1);
      for (let f = 0; f < 4; f++) {
        const [su0, sv0] = signs[f];
        const [su1, sv1] = signs[(f + 1) % 4];
        const flip = (b + f) % 2 === 0;
        const fromBase = flip ? _p0 : _p1;
        const toBase = flip ? _p1 : _p0;

        _cA.copy(fromBase).addScaledVector(_uAxis, su0 * halfWidth).addScaledVector(_vAxis, sv0 * halfWidth);
        _cB.copy(toBase).addScaledVector(_uAxis, su1 * halfWidth).addScaledVector(_vAxis, sv1 * halfWidth);
        pushStrut(list, _cA, _cB, braceRadius, 5);

        _cC.copy(toBase).addScaledVector(_uAxis, su0 * halfWidth).addScaledVector(_vAxis, sv0 * halfWidth);
        _cD.copy(fromBase).addScaledVector(_uAxis, su1 * halfWidth).addScaledVector(_vAxis, sv1 * halfWidth);
        pushStrut(list, _cC, _cD, braceRadius * 0.9, 5);
      }
    }
  }
}

function finalizeTemplate(
  key: string,
  layerInputs: Array<{ material: THREE.Material; geos: THREE.BufferGeometry[] }>,
  boxW: number,
  boxH: number,
  boxD: number,
  hitCenterY?: number
): BatchedBlockTemplate {
  const layers: BatchedLayerTemplate[] = [];
  const localBox = new THREE.Box3();

  for (const inp of layerInputs) {
    const merged = mergeList(inp.geos);
    if (merged) {
      merged.computeBoundingBox();
      merged.computeBoundingSphere();
      if (merged.boundingBox) {
        localBox.union(merged.boundingBox);
      }
      layers.push({ material: inp.material, geometry: merged });
    }
  }

  if (localBox.isEmpty()) {
    localBox.set(
      new THREE.Vector3(-boxW / 2, 0, -boxD / 2),
      new THREE.Vector3(boxW / 2, boxH, boxD / 2)
    );
  }

  const outlineGeometry = buildMergedOutlineGeometry(layers.map((l) => l.geometry));

  const tmpl: BatchedBlockTemplate = {
    key,
    layers,
    outlineGeometry,
    localBox,
    hitCenter: [0, hitCenterY ?? boxH / 2, 0],
    boxW,
    boxH,
    boxD,
  };
  templateCache.set(key, tmpl);
  return tmpl;
}

export function getBatchKeyForBlock(data: VoxelBlock): string | null {
  switch (data.type) {
    case 'truss_vertical':
      return data.gy <= 0.05 ? 'truss_vertical_base' : 'truss_vertical_air';
    case 'truss_horizontal':
      return `truss_horizontal_${data.trussLen ?? 1}`;
    case 'truss_corner':
      return 'truss_corner';
    case 'truss_arch':
      return 'truss_arch';
    case 'truss_gable':
      return data.whiteCanopy !== false ? 'truss_gable_canopy' : 'truss_gable_open';
    case 'truss_flybar':
      return 'truss_flybar';
    case 'truss_circle_ring':
      return 'truss_circle_ring';
    case 'truss_hex_pod':
      return 'truss_hex_pod';
    case 'truss_curved_wing':
      return 'truss_curved_wing';
    case 'mojo_barrier':
      return 'mojo_barrier';
    case 'stage_block': {
      const shape = data.shape ?? 'cube';
      const w = data.scaleW ?? 1;
      const h = data.scaleH ?? 1;
      return `stage_${shape}_${w}_${h}`;
    }
    case 'stage_roof':
      return 'stage_roof';
    case 'stage_side_scrim':
      return 'stage_side_scrim';
    case 'chain_hoist':
      return 'chain_hoist';
    case 'line_array':
      return 'line_array';
    case 'subwoofer':
      return 'subwoofer';
    case 'monitor_wedge':
      return 'monitor_wedge';
    default:
      if (isExpandedTrussType(data.type)) {
        if (data.type === 'truss_pyramid_roof') {
          return data.whiteCanopy !== false ? 'truss_pyramid_roof_canopy' : 'truss_pyramid_roof_open';
        }
        return data.type;
      }
      return null;
  }
}

export function isBatchedStaticBlockType(type: BlockType): boolean {
  return (
    type === 'truss_vertical' ||
    type === 'truss_horizontal' ||
    type === 'truss_corner' ||
    type === 'truss_arch' ||
    type === 'truss_gable' ||
    type === 'truss_flybar' ||
    type === 'truss_circle_ring' ||
    type === 'truss_hex_pod' ||
    type === 'truss_curved_wing' ||
    type === 'mojo_barrier' ||
    type === 'stage_block' ||
    type === 'stage_roof' ||
    type === 'stage_side_scrim' ||
    type === 'chain_hoist' ||
    type === 'line_array' ||
    type === 'subwoofer' ||
    type === 'monitor_wedge' ||
    isExpandedTrussType(type)
  );
}

export function getOrBuildBatchedTemplate(data: VoxelBlock): BatchedBlockTemplate | null {
  const key = getBatchKeyForBlock(data);
  if (!key) return null;
  const cached = templateCache.get(key);
  if (cached) return cached;

  if (isExpandedTrussType(data.type)) {
    const tmpl = buildExpandedTrussTemplate(data.type, key, data);
    if (tmpl.outlineGeometry === undefined && tmpl.layers.length > 0) {
      tmpl.outlineGeometry = buildMergedOutlineGeometry(tmpl.layers.map((l) => l.geometry));
    }
    templateCache.set(key, tmpl);
    return tmpl;
  }

  if (data.type === 'truss_vertical') {
    const isBase = data.gy <= 0.05;
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];

    if (isBase) {
      pushTransformedBox(steelGeos, 0.82, 0.055, 0.82, 0, 0.028, 0);
      for (const [ox, oz] of [
        [-0.48, -0.48],
        [0.48, -0.48],
        [-0.48, 0.48],
        [0.48, 0.48],
      ]) {
        pushTransformedCyl(steelGeos, 0.075, 0.085, 0.04, 10, ox, 0.02, oz);
        pushTransformedCyl(brassGeos, 0.018, 0.018, 0.055, 6, ox, 0.055, oz);
        pushStrut(
          steelGeos,
          new THREE.Vector3(ox * 0.45, 0.32, oz * 0.45),
          new THREE.Vector3(ox, 0.04, oz),
          0.022,
          7
        );
        pushStrut(
          steelGeos,
          new THREE.Vector3(0, 0.04, 0),
          new THREE.Vector3(ox, 0.04, oz),
          0.02,
          7
        );
      }
    }

    pushOpenBoxTrussSpan(
      aluGeos,
      new THREE.Vector3(0, isBase ? 0.06 : 0.0, 0),
      new THREE.Vector3(0, 1.0, 0),
      0.24,
      2
    );
    // Stage Lab collar tie rings at top & bottom end frames + conical spigot couplers & brass safety R-clips
    for (const [sx, sz] of [[-0.24, -0.24], [0.24, -0.24], [0.24, 0.24], [-0.24, 0.24]]) {
      pushTransformedCyl(steelGeos, 0.022, 0.032, 0.065, 8, sx, 0.995, sz);
      pushTransformedCyl(brassGeos, 0.008, 0.008, 0.075, 6, sx, 0.975, sz, 0, 0, Math.PI / 2);
      if (!isBase) {
        pushTransformedCyl(steelGeos, 0.032, 0.022, 0.065, 8, sx, 0.005, sz);
        pushTransformedCyl(brassGeos, 0.008, 0.008, 0.075, 6, sx, 0.025, sz, 0, 0, Math.PI / 2);
      }
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      1,
      1,
      1
    );
  }

  if (data.type === 'truss_horizontal') {
    const len = data.trussLen ?? 1;
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];
    pushOpenBoxTrussSpan(
      aluGeos,
      new THREE.Vector3(-len / 2, 0.5, 0),
      new THREE.Vector3(len / 2, 0.5, 0),
      0.24,
      len * 2
    );
    // End gusset collar plates + conical spigots & brass R-clip locking pins
    for (const dirSign of [-1, 1]) {
      const ex = dirSign * (len / 2 - 0.015);
      for (const sideZ of [-0.24, 0.24]) {
        pushTransformedBox(steelGeos, 0.032, 0.52, 0.014, ex, 0.5, sideZ);
      }
      for (const [sy, sz] of [[-0.24, -0.24], [0.24, -0.24], [0.24, 0.24], [-0.24, 0.24]]) {
        pushTransformedCyl(steelGeos, 0.022, 0.032, 0.065, 8, dirSign * (len / 2 + 0.005), 0.5 + sy, sz, 0, 0, dirSign * -Math.PI / 2);
        pushTransformedCyl(brassGeos, 0.008, 0.008, 0.075, 6, dirSign * (len / 2 - 0.015), 0.5 + sy, sz);
      }
    }
    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      len,
      1,
      1
    );
  }

  if (data.type === 'truss_corner') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const h = 0.24;
    const cy = 0.5;
    const corners = [
      new THREE.Vector3(-h, cy - h, -h),
      new THREE.Vector3(h, cy - h, -h),
      new THREE.Vector3(h, cy - h, h),
      new THREE.Vector3(-h, cy - h, h),
      new THREE.Vector3(-h, cy + h, -h),
      new THREE.Vector3(h, cy + h, -h),
      new THREE.Vector3(h, cy + h, h),
      new THREE.Vector3(-h, cy + h, h),
    ];
    const edges: Array<[number, number]> = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of edges) {
      pushStrut(aluGeos, corners[a], corners[b], 0.032, 8);
    }
    const faceDiags: Array<[number, number]> = [
      [0, 5], [1, 4],
      [3, 6], [2, 7],
      [1, 6], [2, 5],
      [0, 7], [3, 4],
      [4, 6], [5, 7],
      [0, 2], [1, 3],
    ];
    for (const [a, b] of faceDiags) {
      pushStrut(aluGeos, corners[a], corners[b], 0.015, 5);
    }
    // Stage Lab perforated diamond/ring corner gusset plates across X/Z & top faces
    for (const side of [-1, 1]) {
      // Front/Back Z gusset diamonds & center hub collar
      pushTransformedBox(steelGeos, 0.34, 0.03, 0.018, 0, cy, side * (h + 0.008), 0, 0, Math.PI / 4);
      pushTransformedBox(steelGeos, 0.34, 0.03, 0.018, 0, cy, side * (h + 0.008), 0, 0, -Math.PI / 4);
      pushTransformedCyl(aluGeos, 0.085, 0.085, 0.022, 12, 0, cy, side * (h + 0.008), Math.PI / 2, 0, 0);
      // Left/Right X gusset diamonds & center hub collar
      pushTransformedBox(steelGeos, 0.018, 0.03, 0.34, side * (h + 0.008), cy, 0, Math.PI / 4, 0, 0);
      pushTransformedBox(steelGeos, 0.018, 0.03, 0.34, side * (h + 0.008), cy, 0, -Math.PI / 4, 0, 0);
      pushTransformedCyl(aluGeos, 0.085, 0.085, 0.022, 12, side * (h + 0.008), cy, 0, 0, 0, Math.PI / 2);
    }
    for (const [sx, sy] of [[-h, -h], [h, -h], [h, h], [-h, h]]) {
      for (const dirSign of [-1, 1]) {
        pushTransformedCyl(aluGeos, 0.022, 0.032, 0.06, 7, dirSign * (h + 0.002), cy + sy, sx, 0, 0, Math.PI / 2);
        pushTransformedCyl(aluGeos, 0.022, 0.032, 0.06, 7, sx, cy + dirSign * (h + 0.002), sy);
        pushTransformedCyl(aluGeos, 0.022, 0.032, 0.06, 7, sx, cy + sy, dirSign * (h + 0.002), Math.PI / 2, 0, 0);
      }
    }
    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
      ],
      1,
      1,
      1
    );
  }

  if (data.type === 'truss_arch') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];
    const halfW = 0.2;
    const radius = 1.65;
    const legTopY = 1.15;

    for (const sideX of [-radius, radius]) {
      pushTransformedBox(steelGeos, 0.65, 0.05, 0.65, sideX, 0.025, 0);
      for (const [ax, az] of [[-0.26, -0.26], [0.26, -0.26], [-0.26, 0.26], [0.26, 0.26]]) {
        pushTransformedCyl(brassGeos, 0.016, 0.016, 0.055, 6, sideX + ax, 0.055, az);
      }
      pushOpenBoxTrussSpan(
        aluGeos,
        new THREE.Vector3(sideX, 0.05, 0),
        new THREE.Vector3(sideX, legTopY, 0),
        halfW,
        2,
        0.028,
        0.012
      );
      // Stage Lab diamond/ring knee gusset collars where legs meet arch springline
      for (const sz of [-1, 1]) {
        pushTransformedBox(steelGeos, 0.28, 0.026, 0.016, sideX, legTopY, sz * (halfW + 0.008), 0, 0, Math.PI / 4);
        pushTransformedBox(steelGeos, 0.28, 0.026, 0.016, sideX, legTopY, sz * (halfW + 0.008), 0, 0, -Math.PI / 4);
        pushTransformedCyl(aluGeos, 0.072, 0.072, 0.02, 10, sideX, legTopY, sz * (halfW + 0.008), Math.PI / 2, 0, 0);
      }
    }

    const SEGS = 10;
    for (let s = 0; s < SEGS; s++) {
      const a0 = Math.PI - (s / SEGS) * Math.PI;
      const a1 = Math.PI - ((s + 1) / SEGS) * Math.PI;
      const rIn = radius - halfW;
      const rOut = radius + halfW;
      const ring0 = [
        new THREE.Vector3(Math.cos(a0) * rIn, legTopY + Math.sin(a0) * rIn, -halfW),
        new THREE.Vector3(Math.cos(a0) * rOut, legTopY + Math.sin(a0) * rOut, -halfW),
        new THREE.Vector3(Math.cos(a0) * rOut, legTopY + Math.sin(a0) * rOut, halfW),
        new THREE.Vector3(Math.cos(a0) * rIn, legTopY + Math.sin(a0) * rIn, halfW),
      ];
      const ring1 = [
        new THREE.Vector3(Math.cos(a1) * rIn, legTopY + Math.sin(a1) * rIn, -halfW),
        new THREE.Vector3(Math.cos(a1) * rOut, legTopY + Math.sin(a1) * rOut, -halfW),
        new THREE.Vector3(Math.cos(a1) * rOut, legTopY + Math.sin(a1) * rOut, halfW),
        new THREE.Vector3(Math.cos(a1) * rIn, legTopY + Math.sin(a1) * rIn, halfW),
      ];
      for (let f = 0; f < 4; f++) {
        pushStrut(aluGeos, ring0[f], ring1[f], 0.028, 7);
        const nf = (f + 1) % 4;
        pushStrut(aluGeos, ring0[f], ring1[nf], 0.012, 5);
        pushStrut(aluGeos, ring0[nf], ring1[f], 0.012, 5);
      }
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      4,
      3,
      1
    );
  }

  if (data.type === 'truss_gable') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const canopyGeos: THREE.BufferGeometry[] = [];
    const halfW = 0.16;
    const eaveY = 0.35;
    const peakY = 1.55;
    const zFront = 0.78;
    const zBack = -0.78;

    for (const zPos of [zFront, zBack]) {
      pushOpenBoxTrussSpan(
        aluGeos,
        new THREE.Vector3(-1.95, eaveY, zPos),
        new THREE.Vector3(0, peakY, zPos),
        halfW,
        3,
        0.024,
        0.011
      );
      pushOpenBoxTrussSpan(
        aluGeos,
        new THREE.Vector3(0, peakY, zPos),
        new THREE.Vector3(1.95, eaveY, zPos),
        halfW,
        3,
        0.024,
        0.011
      );
      pushOpenBoxTrussSpan(
        aluGeos,
        new THREE.Vector3(-1.95, eaveY, zPos),
        new THREE.Vector3(1.95, eaveY, zPos),
        halfW * 0.85,
        4,
        0.022,
        0.01
      );
    }

    for (const [px, py] of [
      [-1.9, eaveY],
      [0, peakY],
      [1.9, eaveY],
    ]) {
      pushOpenBoxTrussSpan(
        aluGeos,
        new THREE.Vector3(px, py, zBack),
        new THREE.Vector3(px, py, zFront),
        halfW * 0.8,
        2,
        0.022,
        0.01
      );
    }

    if (data.whiteCanopy !== false) {
      const slopeLen = Math.hypot(2.05, peakY - eaveY);
      const slopeAngle = Math.atan2(peakY - eaveY, 2.05);
      pushTransformedBox(
        canopyGeos,
        slopeLen,
        0.035,
        2.02,
        -1.0,
        (eaveY + peakY) / 2 + 0.17,
        0,
        0,
        0,
        slopeAngle
      );
      pushTransformedBox(
        canopyGeos,
        slopeLen,
        0.035,
        2.02,
        1.0,
        (eaveY + peakY) / 2 + 0.17,
        0,
        0,
        0,
        -slopeAngle
      );
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_CANOPY_WHITE_MAT, geos: canopyGeos },
      ],
      4,
      1.8,
      2
    );
  }

  if (data.type === 'truss_flybar') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];

    pushTransformedBox(steelGeos, 0.14, 0.62, 0.62, -0.92, 0.62, 0);
    // Stage Lab diamond gusset collar at rear tower clamp saddle
    pushTransformedBox(steelGeos, 0.16, 0.34, 0.024, -0.92, 0.62, 0, Math.PI / 4, 0, 0);
    pushTransformedBox(steelGeos, 0.16, 0.34, 0.024, -0.92, 0.62, 0, -Math.PI / 4, 0, 0);
    pushOpenBoxTrussSpan(
      aluGeos,
      new THREE.Vector3(-0.88, 0.62, 0),
      new THREE.Vector3(0.95, 0.62, 0),
      0.2,
      3,
      0.028,
      0.012
    );
    pushStrut(
      aluGeos,
      new THREE.Vector3(-0.85, 0.96, 0),
      new THREE.Vector3(0.82, 0.65, 0),
      0.02,
      7
    );
    const shackleGeo = new THREE.TorusGeometry(0.08, 0.022, 8, 14);
    _mat4.makeTranslation(0.78, 0.34, 0);
    steelGeos.push(prepareGeo(shackleGeo, _mat4));
    // Brass clevis shackle pin + bumper spreader plate
    pushTransformedCyl(brassGeos, 0.018, 0.018, 0.14, 8, 0.78, 0.27, 0, Math.PI / 2, 0, 0);
    pushTransformedBox(steelGeos, 0.36, 0.06, 0.44, 0.78, 0.22, 0);

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      2,
      1,
      1
    );
  }

  if (data.type === 'truss_circle_ring') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];
    const radius = 1.85;
    const halfW = 0.2;
    const rIn = radius - halfW;
    const rOut = radius + halfW;
    const yBot = 0.05;
    const yTop = 0.45;
    const SEGS = 16;

    for (let s = 0; s < SEGS; s++) {
      const a0 = (s / SEGS) * Math.PI * 2;
      const a1 = ((s + 1) / SEGS) * Math.PI * 2;
      const ring0 = [
        new THREE.Vector3(Math.cos(a0) * rIn, yBot, Math.sin(a0) * rIn),
        new THREE.Vector3(Math.cos(a0) * rOut, yBot, Math.sin(a0) * rOut),
        new THREE.Vector3(Math.cos(a0) * rOut, yTop, Math.sin(a0) * rOut),
        new THREE.Vector3(Math.cos(a0) * rIn, yTop, Math.sin(a0) * rIn),
      ];
      const ring1 = [
        new THREE.Vector3(Math.cos(a1) * rIn, yBot, Math.sin(a1) * rIn),
        new THREE.Vector3(Math.cos(a1) * rOut, yBot, Math.sin(a1) * rOut),
        new THREE.Vector3(Math.cos(a1) * rOut, yTop, Math.sin(a1) * rOut),
        new THREE.Vector3(Math.cos(a1) * rIn, yTop, Math.sin(a1) * rIn),
      ];
      for (let f = 0; f < 4; f++) {
        pushStrut(aluGeos, ring0[f], ring1[f], 0.03, 7);
        const nf = (f + 1) % 4;
        pushStrut(aluGeos, ring0[f], ring0[nf], 0.015, 5);
        pushStrut(aluGeos, ring0[f], ring1[nf], 0.013, 5);
        pushStrut(aluGeos, ring0[nf], ring1[f], 0.013, 5);
      }
    }

    // 4 Cardinal steel rigging shackle brackets + gusset collars & brass shackle pins
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2;
      const px = Math.cos(a) * radius;
      const pz = Math.sin(a) * radius;
      pushTransformedBox(steelGeos, 0.24, 0.07, 0.44, px, yTop + 0.04, pz, 0, -a, 0);
      pushTransformedCyl(aluGeos, 0.085, 0.085, 0.46, 10, px, (yBot + yTop) * 0.5, pz);
      const lug = new THREE.TorusGeometry(0.068, 0.018, 7, 12);
      _euler.set(0, -a, 0);
      _quat.setFromEuler(_euler);
      _mid.set(px, yTop + 0.13, pz);
      _mat4.compose(_mid, _quat, _scaleVec);
      steelGeos.push(prepareGeo(lug, _mat4));
      pushTransformedCyl(brassGeos, 0.015, 0.015, 0.14, 7, px, yTop + 0.08, pz, 0, -a, Math.PI / 2);
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      4.2,
      0.65,
      4.2
    );
  }

  if (data.type === 'truss_hex_pod') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];
    const radius = 1.65;
    const cy = 0.25;
    const verts: THREE.Vector3[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3;
      verts.push(new THREE.Vector3(Math.cos(a) * radius, cy, Math.sin(a) * radius));
    }
    const centerPt = new THREE.Vector3(0, cy, 0);

    for (let k = 0; k < 6; k++) {
      const a = verts[k];
      const b = verts[(k + 1) % 6];
      pushOpenBoxTrussSpan(aluGeos, a, b, 0.17, 3, 0.026, 0.012);
      pushOpenBoxTrussSpan(aluGeos, centerPt, a, 0.14, 2, 0.022, 0.01);

      // Corner steel coupler block + hoisting shackle + brass clevis pin
      const ang = (k * Math.PI) / 3;
      pushTransformedCyl(steelGeos, 0.21, 0.21, 0.42, 6, a.x, cy, a.z, 0, ang, 0);
      const shackle = new THREE.TorusGeometry(0.06, 0.016, 7, 12);
      _euler.set(0, -ang, 0);
      _quat.setFromEuler(_euler);
      _mid.set(a.x, cy + 0.27, a.z);
      _mat4.compose(_mid, _quat, _scaleVec);
      steelGeos.push(prepareGeo(shackle, _mat4));
      pushTransformedCyl(brassGeos, 0.014, 0.014, 0.12, 7, a.x, cy + 0.23, a.z, 0, -ang, Math.PI / 2);
    }

    // Center 6-way steel mothergrid hub
    pushTransformedCyl(steelGeos, 0.34, 0.34, 0.44, 6, 0, cy, 0);
    pushTransformedCyl(aluGeos, 0.12, 0.12, 0.47, 12, 0, cy, 0);
    const centerRing = new THREE.TorusGeometry(0.085, 0.022, 8, 14);
    _mat4.makeTranslation(0, cy + 0.29, 0);
    steelGeos.push(prepareGeo(centerRing, _mat4));

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      3.6,
      0.65,
      3.2
    );
  }

  if (data.type === 'truss_curved_wing') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const halfW = 0.18;

    // Heavy floor baseplate + 4 outrigger pads
    pushTransformedBox(steelGeos, 0.92, 0.06, 0.84, -1.22, 0.03, 0);
    for (const [ox, oz] of [
      [-1.58, -0.34],
      [-0.86, -0.34],
      [-1.58, 0.34],
      [-0.86, 0.34],
    ]) {
      pushTransformedCyl(steelGeos, 0.065, 0.075, 0.045, 10, ox, 0.022, oz);
    }

    const SEGS = 10;
    const rings: THREE.Vector3[][] = [];
    for (let i = 0; i <= SEGS; i++) {
      const t = i / SEGS;
      const cx = -1.22 + 2.55 * Math.pow(t, 1.38);
      const cy = 0.06 + 3.36 * Math.sin(t * Math.PI * 0.5);
      // Tangent derivative
      const dt = 0.01;
      const t2 = Math.min(1, t + dt);
      const t1 = Math.max(0, t - dt);
      const dx = (-1.22 + 2.55 * Math.pow(t2, 1.38)) - (-1.22 + 2.55 * Math.pow(t1, 1.38));
      const dy = (0.06 + 3.36 * Math.sin(t2 * Math.PI * 0.5)) - (0.06 + 3.36 * Math.sin(t1 * Math.PI * 0.5));
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      rings.push([
        new THREE.Vector3(cx - nx * halfW, cy - ny * halfW, -halfW),
        new THREE.Vector3(cx + nx * halfW, cy + ny * halfW, -halfW),
        new THREE.Vector3(cx + nx * halfW, cy + ny * halfW, halfW),
        new THREE.Vector3(cx - nx * halfW, cy - ny * halfW, halfW),
      ]);
    }

    for (let s = 0; s < SEGS; s++) {
      const r0 = rings[s];
      const r1 = rings[s + 1];
      for (let f = 0; f < 4; f++) {
        pushStrut(aluGeos, r0[f], r1[f], 0.028, 7);
        const nf = (f + 1) % 4;
        pushStrut(aluGeos, r0[f], r0[nf], 0.015, 5);
        pushStrut(aluGeos, r0[f], r1[nf], 0.012, 5);
        pushStrut(aluGeos, r0[nf], r1[f], 0.012, 5);
      }
    }
    // End ring cap
    for (let f = 0; f < 4; f++) {
      pushStrut(aluGeos, rings[SEGS][f], rings[SEGS][(f + 1) % 4], 0.016, 5);
    }

    // Top cantilevered head plate + twin rigging shackles
    pushTransformedBox(steelGeos, 0.56, 0.065, 0.52, 1.33, 3.45, 0);
    for (const sz of [-0.14, 0.14]) {
      const sh = new THREE.TorusGeometry(0.055, 0.015, 7, 12);
      _mat4.makeTranslation(1.33, 3.53, sz);
      steelGeos.push(prepareGeo(sh, _mat4));
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
      ],
      3.2,
      3.6,
      0.8
    );
  }

  if (data.type === 'mojo_barrier') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const treadGeos: THREE.BufferGeometry[] = [];
    const pinGeos: THREE.BufferGeometry[] = [];

    // Kick-plate & diamond-tread crowd front lip
    pushTransformedBox(aluGeos, 0.98, 0.042, 0.56, 0, 0.065, 0.28, 0.16, 0, 0);
    pushTransformedBox(treadGeos, 0.98, 0.026, 0.14, 0, 0.014, 0.54);
    pushTransformedBox(treadGeos, 0.96, 0.018, 0.44, 0, 0.088, 0.27, 0.16, 0, 0);

    // Wall group matrix: translate(0, 0.08, 0.04) * rotateX(0.08)
    const wallMat = new THREE.Matrix4()
      .makeTranslation(0, 0.08, 0.04)
      .multiply(new THREE.Matrix4().makeRotationX(0.08));
    const localMat = new THREE.Matrix4();

    const addWallGeo = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry, px: number, py: number, pz: number) => {
      localMat.makeTranslation(px, py, pz);
      localMat.premultiply(wallMat);
      list.push(prepareGeo(g, localMat));
    };

    addWallGeo(aluGeos, new THREE.BoxGeometry(0.056, 1.0, 0.06), -0.468, 0.5, 0);
    addWallGeo(aluGeos, new THREE.BoxGeometry(0.056, 1.0, 0.06), 0.468, 0.5, 0);
    addWallGeo(aluGeos, new THREE.BoxGeometry(0.98, 0.068, 0.058), 0, 0.04, 0);
    addWallGeo(aluGeos, new THREE.BoxGeometry(0.92, 0.044, 0.048), 0, 0.5, 0);

    // Rolled safety bullnose top rail + end collars
    const bullnoseGeo = new THREE.CylinderGeometry(0.048, 0.048, 0.99, 12);
    bullnoseGeo.rotateZ(Math.PI / 2);
    addWallGeo(aluGeos, bullnoseGeo, 0, 1.01, 0.02);
    for (const sx of [-0.47, 0.47]) {
      const capGeo = new THREE.SphereGeometry(0.048, 8, 6);
      addWallGeo(aluGeos, capGeo, sx, 1.01, 0.02);
    }

    for (let i = 0; i < 9; i++) {
      const x = -0.38 + (i / 8) * 0.76;
      addWallGeo(aluGeos, new THREE.CylinderGeometry(0.012, 0.012, 0.92, 6), x, 0.51, 0);
    }

    // Interlock side lug pins & bolted hinge cleats
    for (const sx of [-0.49, 0.49]) {
      for (const py of [0.28, 0.76]) {
        addWallGeo(pinGeos, new THREE.CylinderGeometry(0.024, 0.024, 0.085, 8), sx, py, 0);
        addWallGeo(aluGeos, new THREE.BoxGeometry(0.04, 0.07, 0.07), sx * 0.95, py, -0.02);
      }
    }

    // Security rear diamond-tread step + side A-frame struts + gusset plates
    pushTransformedBox(treadGeos, 0.94, 0.044, 0.44, 0, 0.19, -0.25);
    for (const sx of [-0.45, 0.45]) {
      pushTransformedBox(aluGeos, 0.058, 0.042, 0.5, sx, 0.021, -0.24);
      pushTransformedBox(aluGeos, 0.042, 0.8, 0.046, sx, 0.46, -0.22, -0.56, 0, 0);
      pushTransformedBox(aluGeos, 0.042, 0.22, 0.042, sx, 0.12, -0.44);
      pushTransformedBox(pinGeos, 0.052, 0.08, 0.08, sx, 0.76, -0.02);
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_MOJO_ALU_MAT, geos: aluGeos },
        { material: SHARED_MOJO_TREAD_MAT, geos: treadGeos },
        { material: SHARED_MOJO_PIN_MAT, geos: pinGeos },
      ],
      1.0,
      1.14,
      1.08,
      0.57
    );
  }

  if (data.type === 'stage_block') {
    const shape = data.shape ?? 'cube';
    const w = data.scaleW ?? 1;
    const h = data.scaleH ?? 1;
    let d = 1;
    if (shape === 'cylinder') d = w;
    else if (shape === 'wedge') d = Math.max(1, w * 0.5);
    else if (shape === 'ramp') d = Math.max(1.4, Math.min(2.4, w * 0.7));
    else if (shape === 'triangle') d = Math.max(1, w * 0.85);

    const darkGeos: THREE.BufferGeometry[] = [];
    const bodyGeos: THREE.BufferGeometry[] = [];
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];

    const deckT = Math.min(0.08, h * 0.2);

    if (shape === 'cube') {
      // Phenolic hex-grip StageDex top surface + extruded aluminum perimeter edge rails + steel corner lock brackets
      pushTransformedBox(bodyGeos, w - 0.03, deckT, d - 0.03, 0, h - deckT * 0.5, 0);
      const railH = Math.min(0.11, h * 0.25);
      const railY = h - railH * 0.5;
      pushTransformedBox(aluGeos, w, railH, 0.03, 0, railY, d / 2 - 0.015);
      pushTransformedBox(aluGeos, w, railH, 0.03, 0, railY, -d / 2 + 0.015);
      pushTransformedBox(aluGeos, 0.03, railH, d - 0.06, -w / 2 + 0.015, railY, 0);
      pushTransformedBox(aluGeos, 0.03, railH, d - 0.06, w / 2 - 0.015, railY, 0);
      for (const cx of [-w / 2 + 0.045, w / 2 - 0.045]) {
        for (const cz of [-d / 2 + 0.045, d / 2 - 0.045]) {
          pushTransformedBox(steelGeos, 0.09, railH + 0.008, 0.09, cx, railY, cz);
        }
      }

      if (h > 0.36) {
        // Tall StageDex platform: upper under-frame beam + 4 telescopic aluminum/steel legs + X-bracing + footpads
        const frameH = Math.min(0.14, h * 0.24);
        pushTransformedBox(darkGeos, w - 0.06, frameH, d - 0.06, 0, h - frameH * 0.5 - 0.01, 0);
        const legH = Math.max(0.12, h - frameH);
        const lx = Math.max(0.18, w / 2 - 0.11);
        const lz = Math.max(0.18, d / 2 - 0.11);
        const corners: Array<[number, number]> = [
          [-lx, -lz],
          [lx, -lz],
          [-lx, lz],
          [lx, lz],
        ];
        for (const [cx, cz] of corners) {
          pushTransformedCyl(aluGeos, 0.031, 0.031, legH, 8, cx, legH * 0.5, cz);
          pushTransformedBox(steelGeos, 0.085, 0.075, 0.085, cx, h - frameH - 0.022, cz);
          pushTransformedBox(darkGeos, 0.095, 0.026, 0.095, cx, 0.013, cz);
        }
        // Horizontal lower tie bars & diagonal X cross-brace tubes across all 4 perimeter faces
        if (legH >= 0.28) {
          const bTop = legH * 0.88;
          const bBot = Math.max(0.06, legH * 0.14);
          pushStrut(steelGeos, _p0.set(-lx, bBot, lz), _p1.set(lx, bTop, lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(lx, bBot, lz), _p1.set(-lx, bTop, lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(-lx, bBot, -lz), _p1.set(lx, bTop, -lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(lx, bBot, -lz), _p1.set(-lx, bTop, -lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(-lx, bBot, -lz), _p1.set(-lx, bTop, lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(-lx, bBot, lz), _p1.set(-lx, bTop, -lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(lx, bBot, -lz), _p1.set(lx, bTop, lz), 0.014, 6);
          pushStrut(steelGeos, _p0.set(lx, bBot, lz), _p1.set(lx, bTop, -lz), 0.014, 6);
          // Lower horizontal aluminum perimeter frame ties
          pushStrut(aluGeos, _p0.set(-lx, bBot, lz), _p1.set(lx, bBot, lz), 0.014, 6);
          pushStrut(aluGeos, _p0.set(-lx, bBot, -lz), _p1.set(lx, bBot, -lz), 0.014, 6);
        }
      } else {
        pushTransformedBox(darkGeos, w - 0.03, Math.max(0.04, h - deckT * 0.5), d - 0.03, 0, (h - deckT * 0.5) * 0.5, 0);
      }
    } else if (shape === 'cylinder') {
      const r = w * 0.49;
      pushTransformedCyl(bodyGeos, r, r, Math.min(0.07, h * 0.18), 24, 0, h - Math.min(0.035, h * 0.09), 0);
      pushTransformedCyl(aluGeos, r + 0.012, r + 0.012, Math.min(0.08, h * 0.2), 24, 0, h - Math.min(0.04, h * 0.1), 0);
      if (h > 0.36) {
        const frameH = Math.min(0.14, h * 0.24);
        pushTransformedCyl(darkGeos, r * 0.94, r * 0.94, frameH, 20, 0, h - frameH * 0.5 - 0.01, 0);
        const legH = Math.max(0.12, h - frameH);
        const lr = r * 0.74;
        const legPts: Array<[number, number]> = [];
        for (let k = 0; k < 4; k++) {
          const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
          const cx = Math.cos(a) * lr;
          const cz = Math.sin(a) * lr;
          legPts.push([cx, cz]);
          pushTransformedCyl(aluGeos, 0.028, 0.028, legH, 8, cx, legH * 0.5, cz);
          pushTransformedBox(steelGeos, 0.075, 0.07, 0.075, cx, h - frameH - 0.022, cz);
          pushTransformedCyl(darkGeos, 0.048, 0.052, 0.024, 8, cx, 0.012, cz);
        }
        if (legH >= 0.28) {
          const bTop = legH * 0.88;
          const bBot = Math.max(0.06, legH * 0.14);
          for (let k = 0; k < 4; k++) {
            const [x0, z0] = legPts[k];
            const [x1, z1] = legPts[(k + 1) % 4];
            pushStrut(steelGeos, _p0.set(x0, bBot, z0), _p1.set(x1, bTop, z1), 0.013, 6);
            pushStrut(steelGeos, _p0.set(x1, bBot, z1), _p1.set(x0, bTop, z0), 0.013, 6);
            pushStrut(aluGeos, _p0.set(x0, bBot, z0), _p1.set(x1, bBot, z1), 0.013, 6);
          }
        }
      } else {
        pushTransformedCyl(darkGeos, r - 0.01, r - 0.01, h, 24, 0, h / 2, 0);
      }
    } else if (shape === 'wedge') {
      const s = new THREE.Shape();
      const hw = w / 2;
      const hd = d / 2;
      s.moveTo(-hw, -hd);
      s.lineTo(hw, -hd);
      s.quadraticCurveTo(hw * 0.65, hd, 0, hd);
      s.quadraticCurveTo(-hw * 0.65, hd, -hw, -hd);
      const extGeo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 14 });
      extGeo.rotateX(-Math.PI / 2);
      bodyGeos.push(prepareGeo(extGeo));
      const railH = Math.min(0.08, h * 0.2);
      pushTransformedBox(aluGeos, w, railH, 0.028, 0, h - railH * 0.5, -hd + 0.014);
      for (const sx of [-hw + 0.05, hw - 0.05]) {
        pushTransformedBox(steelGeos, 0.09, railH + 0.008, 0.09, sx, h - railH * 0.5, -hd + 0.045);
        pushTransformedBox(darkGeos, 0.08, 0.022, 0.08, sx, 0.011, -hd + 0.045);
      }
    } else if (shape === 'triangle') {
      const s = new THREE.Shape();
      const hw = w / 2;
      const hd = d / 2;
      s.moveTo(-hw, -hd);
      s.lineTo(hw, -hd);
      s.lineTo(0, hd);
      s.closePath();
      const extGeo = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false });
      extGeo.rotateX(-Math.PI / 2);
      bodyGeos.push(prepareGeo(extGeo));
      const railH = Math.min(0.08, h * 0.2);
      pushTransformedBox(aluGeos, w, railH, 0.028, 0, h - railH * 0.5, -hd + 0.014);
      for (const sx of [-hw + 0.05, hw - 0.05]) {
        pushTransformedBox(steelGeos, 0.09, railH + 0.008, 0.09, sx, h - railH * 0.5, -hd + 0.045);
      }
      pushTransformedBox(steelGeos, 0.09, railH + 0.008, 0.09, 0, h - railH * 0.5, hd - 0.06);
    } else if (shape === 'ramp') {
      const steps = h <= 0.6 ? 3 : h <= 1.2 ? 4 : 6;
      const stepH = h / steps;
      const stepD = d / steps;
      for (let i = 0; i < steps; i++) {
        const curH = stepH * (i + 1);
        const cz = d / 2 - stepD * (i + 0.5);
        pushTransformedBox(
          i % 2 === 0 ? darkGeos : bodyGeos,
          w - 0.02,
          curH,
          stepD + 0.01,
          0,
          curH / 2,
          cz
        );
        // Brushed aluminum stair-step nosing strip & corner steel clamp blocks
        pushTransformedBox(aluGeos, w, 0.022, 0.032, 0, curH - 0.01, cz + stepD * 0.45);
      }
      for (const sx of [-w / 2 + 0.02, w / 2 - 0.02]) {
        pushTransformedBox(steelGeos, 0.04, 0.05, d, sx, 0.025, 0);
      }
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_DARK_MAT, geos: darkGeos },
        { material: SHARED_STAGE_DECK_MAT, geos: bodyGeos },
        { material: SHARED_BRUSHED_ALU_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
      ],
      w,
      h,
      d
    );
  }

  if (data.type === 'stage_roof') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const darkGeos: THREE.BufferGeometry[] = [];
    const canopyGeos: THREE.BufferGeometry[] = [];

    // 4m wide (X: -2..+2) x 3m deep (Z: -1.5..+1.5) arched modular festival roof canopy
    // Bottom perimeter box truss rails + heavy steel corner gusset junction cubes
    for (const cz of [-1.36, 1.36]) {
      pushTransformedBox(aluGeos, 4.0, 0.22, 0.22, 0, 0.14, cz);
    }
    for (const cx of [-1.86, 1.86]) {
      pushTransformedBox(aluGeos, 0.22, 0.22, 3.0, cx, 0.14, 0);
      for (const cz of [-1.36, 1.36]) {
        pushTransformedBox(steelGeos, 0.34, 0.34, 0.34, cx, 0.17, cz);
      }
    }

    // 3 Curved 4-chord Aluminum Roof Arch Trusses (at Z = -1.36, 0, +1.36) + diagonal bracing
    const segs = 8;
    const archSpan = 3.72;
    const archRise = 1.24;
    for (const az of [-1.36, 0, 1.36]) {
      for (let i = 0; i < segs; i++) {
        const t0 = i / segs;
        const t1 = (i + 1) / segs;
        const x0 = -archSpan / 2 + t0 * archSpan;
        const x1 = -archSpan / 2 + t1 * archSpan;
        const y0 = 0.26 + Math.sin(t0 * Math.PI) * archRise;
        const y1 = 0.26 + Math.sin(t1 * Math.PI) * archRise;

        // Upper & lower arch chords
        pushStrut(aluGeos, _p0.set(x0, y0 + 0.12, az - 0.08), _p1.set(x1, y1 + 0.12, az - 0.08), 0.024, 6);
        pushStrut(aluGeos, _p0.set(x0, y0 + 0.12, az + 0.08), _p1.set(x1, y1 + 0.12, az + 0.08), 0.024, 6);
        pushStrut(aluGeos, _p0.set(x0, y0 - 0.1, az - 0.08), _p1.set(x1, y1 - 0.1, az - 0.08), 0.024, 6);
        pushStrut(aluGeos, _p0.set(x0, y0 - 0.1, az + 0.08), _p1.set(x1, y1 - 0.1, az + 0.08), 0.024, 6);
        // Diagonal cross-bracing web tubes
        pushStrut(aluGeos, _p0.set(x0, y0 - 0.1, az + 0.08), _p1.set(x1, y1 + 0.12, az + 0.08), 0.013, 6);
        pushStrut(aluGeos, _p0.set(x0, y0 - 0.1, az - 0.08), _p1.set(x1, y1 + 0.12, az - 0.08), 0.013, 6);
        pushStrut(aluGeos, _p0.set(x0, y0 + 0.12, az - 0.08), _p1.set(x0, y0 + 0.12, az + 0.08), 0.014, 6);
      }
    }

    // Longitudinal purlin beams & segmented curved canopy weather skin
    for (let i = 0; i < segs; i++) {
      const tm = (i + 0.5) / segs;
      const xm = -archSpan / 2 + tm * archSpan;
      const ym = 0.26 + Math.sin(tm * Math.PI) * archRise;
      const slope = Math.atan2(Math.cos(tm * Math.PI) * Math.PI * archRise, archSpan);

      // Structural purlin connecting front/mid/back arches
      if (i % 2 === 1) {
        pushTransformedBox(steelGeos, 0.07, 0.07, 2.86, xm, ym + 0.11, 0, 0, 0, slope);
      }

      const segW = (archSpan / segs) / Math.cos(slope) + 0.04;
      pushTransformedBox(canopyGeos, segW, 0.028, 3.04, xm, ym + 0.17, 0, 0, 0, slope);
      pushTransformedBox(darkGeos, segW, 0.018, 2.94, xm, ym + 0.145, 0, 0, 0, slope);
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_DARK_MAT, geos: darkGeos },
        { material: SHARED_CANOPY_WHITE_MAT, geos: canopyGeos },
      ],
      4,
      1.65,
      3
    );
  }

  if (data.type === 'stage_side_scrim') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const darkGeos: THREE.BufferGeometry[] = [];
    const scrimGeos: THREE.BufferGeometry[] = [];

    // Top 3m aluminum header truss bar + steel rigging pick-up shackles
    pushTransformedBox(aluGeos, 3.0, 0.18, 0.18, 0, 5.06, 0);
    for (const sx of [-1.25, 0, 1.25]) {
      pushTransformedBox(steelGeos, 0.09, 0.12, 0.22, sx, 5.14, 0);
    }
    // Left & Right Keder vertical aluminum guide tracks + steel wind tie-down braces
    for (const sx of [-1.45, 1.45]) {
      pushTransformedBox(aluGeos, 0.09, 5.0, 0.1, sx, 2.54, 0);
      pushTransformedBox(steelGeos, 0.2, 0.06, 0.28, sx, 0.03, 0);
    }
    // Weighted bottom steel ballast pipe keeping acoustic mesh taut
    pushTransformedCyl(steelGeos, 0.042, 0.042, 2.96, 10, 0, 0.07, 0, 0, 0, Math.PI / 2);
    // Black wind-permeable acoustic scrim panel + reinforced perimeter border
    pushTransformedBox(scrimGeos, 2.82, 4.86, 0.032, 0, 2.52, 0);
    for (const ry of [1.2, 2.5, 3.8]) {
      pushTransformedBox(darkGeos, 2.84, 0.05, 0.046, 0, ry, 0);
    }

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_POWDER_COAT_MAT, geos: darkGeos },
        { material: SHARED_CANOPY_DARK_MAT, geos: scrimGeos },
      ],
      3,
      5.2,
      0.28
    );
  }

  if (data.type === 'chain_hoist') {
    const motorGeos: THREE.BufferGeometry[] = [];
    const bodyGeos: THREE.BufferGeometry[] = [];
    const aluGeos: THREE.BufferGeometry[] = [];
    const brassGeos: THREE.BufferGeometry[] = [];
    // Overhead I-beam trolley saddle + upper beam clamp plates
    pushTransformedBox(aluGeos, 0.62, 0.055, 0.24, 0, 0.96, 0);
    pushTransformedBox(bodyGeos, 0.28, 0.1, 0.28, 0, 0.91, 0);
    for (const sx of [-0.09, 0.09]) {
      pushTransformedCyl(aluGeos, 0.022, 0.022, 0.14, 8, sx, 0.92, 0, Math.PI / 2, 0, 0);
    }
    // Suspension shackle stem + ribbed Lodestar-style motor drum + gearbox housing
    pushTransformedCyl(aluGeos, 0.024, 0.024, 0.22, 8, 0, 0.78, 0);
    pushTransformedCyl(motorGeos, 0.165, 0.165, 0.42, 16, 0, 0.62, 0, 0, 0, Math.PI / 2);
    pushTransformedBox(bodyGeos, 0.28, 0.26, 0.26, 0, 0.62, 0);
    // Compact side canvas chain bag + twin parallel load chains down to forged hook
    pushTransformedBox(bodyGeos, 0.14, 0.24, 0.16, 0.19, 0.45, 0);
    for (const cx of [-0.045, 0.045]) {
      pushTransformedCyl(aluGeos, 0.013, 0.013, 0.48, 8, cx, 0.34, 0);
    }
    pushTransformedBox(bodyGeos, 0.14, 0.055, 0.07, 0, 0.15, 0);
    const hookGeo = new THREE.TorusGeometry(0.068, 0.02, 8, 14, Math.PI * 1.45);
    _euler.set(0, 0, Math.PI * 0.75);
    _quat.setFromEuler(_euler);
    _mid.set(0, 0.085, 0);
    _mat4.compose(_mid, _quat, _scaleVec);
    brassGeos.push(prepareGeo(hookGeo, _mat4));
    return finalizeTemplate(
      key,
      [
        { material: SHARED_HEATSINK_MAT, geos: motorGeos },
        { material: SHARED_POWDER_COAT_MAT, geos: bodyGeos },
        { material: SHARED_BRUSHED_ALU_MAT, geos: aluGeos },
        { material: SHARED_BRASS_MAT, geos: brassGeos },
      ],
      1,
      1,
      1
    );
  }

  if (data.type === 'line_array') {
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const redGeos: THREE.BufferGeometry[] = [];
    const grilleGeos: THREE.BufferGeometry[] = [];
    const darkGeos: THREE.BufferGeometry[] = [];
    const cableGeos: THREE.BufferGeometry[] = [];
    const ledGeos: THREE.BufferGeometry[] = [];

    // Bottom rubber stacking isolators / interlocking pads (flush at y = 0.0)
    for (const fx of [-0.31, 0.31]) {
      for (const fz of [-0.17, 0.16]) {
        pushTransformedBox(darkGeos, 0.075, 0.014, 0.075, fx, 0.007, fz);
      }
    }

    // Signature Stage Lab Crimson Red Line-Array Acoustic Enclosure (centered at y = 0.14)
    pushTransformedBox(redGeos, 0.78, 0.242, 0.44, 0, 0.14, -0.01);
    // Protective black side-cheek bumper bevels & recessed dual oval handle pockets
    for (const sx of [-0.394, 0.394]) {
      pushTransformedBox(redGeos, 0.022, 0.236, 0.36, sx, 0.14, -0.01);
      // Dual recessed dark handle wells (upper & lower, matching L-Acoustics K2/Kara side shells)
      for (const hz of [-0.075, 0.065]) {
        pushTransformedBox(darkGeos, 0.016, 0.088, 0.078, sx + Math.sign(sx) * 0.006, 0.14, hz);
        pushTransformedBox(aluGeos, 0.012, 0.018, 0.056, sx + Math.sign(sx) * 0.01, 0.14, hz);
      }
    }

    // Top & bottom aluminum inter-cabinet alignment link bars & central rear splay spine
    pushTransformedBox(aluGeos, 0.74, 0.022, 0.04, 0, 0.011, 0.17);
    pushTransformedBox(aluGeos, 0.74, 0.022, 0.04, 0, 0.269, 0.17);
    pushTransformedBox(steelGeos, 0.14, 0.28, 0.04, 0, 0.14, -0.228);

    // Side full-height aluminum rigging link rails & quick-lock splay pins
    for (const sx of [-0.398, 0.398]) {
      pushTransformedBox(aluGeos, 0.032, 0.28, 0.072, sx, 0.14, 0.15);
      pushTransformedBox(aluGeos, 0.028, 0.28, 0.064, sx, 0.14, -0.17);
      for (const py of [0.052, 0.228]) {
        pushTransformedCyl(
          steelGeos,
          0.013,
          0.013,
          0.048,
          8,
          sx + (sx > 0 ? 0.018 : -0.018),
          py,
          0.15,
          0,
          0,
          Math.PI / 2
        );
      }
    }

    // Perforated Hex-Mesh Steel Front Grille + Dual Low-Mid Cones & Flared HF Dosimetric Waveguide
    pushTransformedBox(grilleGeos, 0.70, 0.215, 0.028, 0, 0.14, 0.218);
    for (const hx of [-0.22, 0.22]) {
      pushTransformedCyl(darkGeos, 0.092, 0.052, 0.034, 14, hx, 0.14, 0.20, Math.PI / 2, 0, 0);
      const dustGeo = new THREE.SphereGeometry(0.034, 10, 6);
      _mat4.makeTranslation(hx, 0.14, 0.212);
      aluGeos.push(prepareGeo(dustGeo, _mat4));
    }
    pushTransformedBox(darkGeos, 0.11, 0.19, 0.032, 0, 0.14, 0.205);
    pushTransformedBox(aluGeos, 0.022, 0.17, 0.024, -0.048, 0.14, 0.212, 0, 0.25, 0);
    pushTransformedBox(aluGeos, 0.022, 0.17, 0.024, 0.048, 0.14, 0.212, 0, -0.25, 0);

    // Rear Recessed Matte-Black Neutrik Speakon NL4 Connector Bay + Twin Link Sockets
    pushTransformedBox(darkGeos, 0.36, 0.165, 0.02, 0, 0.14, -0.232);
    pushTransformedBox(steelGeos, 0.24, 0.115, 0.016, 0, 0.14, -0.238);
    for (const nx of [-0.055, 0.055]) {
      pushTransformedCyl(darkGeos, 0.019, 0.019, 0.024, 10, nx, 0.14, -0.248, Math.PI / 2, 0, 0);
      pushTransformedCyl(aluGeos, 0.012, 0.012, 0.028, 8, nx, 0.14, -0.25, Math.PI / 2, 0, 0);
    }

    // Curved Copper-Orange Rear Speakon Jumper Cable (daisy-chaining vertically between stacked cabinets)
    const jumperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.055, 0.14, -0.256),
      new THREE.Vector3(-0.055, 0.155, -0.295),
      new THREE.Vector3(-0.015, 0.22, -0.305),
      new THREE.Vector3(0.04, 0.285, -0.285),
      new THREE.Vector3(0.055, 0.34, -0.256),
    ]);
    const jumperGeo = new THREE.TubeGeometry(jumperCurve, 10, 0.0085, 6, false);
    cableGeos.push(prepareGeo(jumperGeo));
    // Speakon blue/silver plug boots at jumper entry
    pushTransformedCyl(steelGeos, 0.014, 0.014, 0.028, 8, -0.055, 0.14, -0.258, Math.PI / 2, 0, 0);

    // Front & Rear Power/Signal Status LEDs
    pushTransformedBox(ledGeos, 0.026, 0.014, 0.014, 0.32, 0.055, 0.236);
    pushTransformedBox(ledGeos, 0.026, 0.014, 0.014, 0.29, 0.195, -0.236);

    return finalizeTemplate(
      key,
      [
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_TOURING_RED_MAT, geos: redGeos },
        { material: SHARED_HEX_GRILLE_MAT, geos: grilleGeos },
        { material: SHARED_DARK_MAT, geos: darkGeos },
        { material: SHARED_COPPER_CABLE_MAT, geos: cableGeos },
        { material: SHARED_SPEAKER_LED_MAT, geos: ledGeos },
      ],
      0.86,
      0.28,
      0.50
    );
  }

  if (data.type === 'subwoofer') {
    const polyGeos: THREE.BufferGeometry[] = [];
    const darkGeos: THREE.BufferGeometry[] = [];
    const grilleGeos: THREE.BufferGeometry[] = [];
    const aluGeos: THREE.BufferGeometry[] = [];
    const steelGeos: THREE.BufferGeometry[] = [];
    const orangeGeos: THREE.BufferGeometry[] = [];
    const ledGeos: THREE.BufferGeometry[] = [];

    // Touring Wheeled Caster Dolly Base (flush at y = 0.0 with 4 bright orange polyurethane casters)
    pushTransformedBox(darkGeos, 0.96, 0.028, 0.88, 0, 0.088, -0.01);
    for (const wx of [-0.39, 0.39]) {
      for (const wz of [-0.33, 0.31]) {
        pushTransformedCyl(orangeGeos, 0.036, 0.036, 0.028, 12, wx, 0.036, wz, 0, 0, Math.PI / 2);
        pushTransformedBox(steelGeos, 0.044, 0.046, 0.052, wx, 0.06, wz);
      }
    }

    // Textured Matte-Black Polyurea Dual-18" Touring Enclosure mounted on dolly (y = 0.102 .. 0.95)
    pushTransformedBox(polyGeos, 0.94, 0.848, 0.86, 0, 0.526, -0.01);
    // Protective corner bumper rails & recessed dual carry handles per side
    for (const bx of [-0.45, 0.45]) {
      pushTransformedBox(darkGeos, 0.06, 0.858, 0.88, bx, 0.526, -0.01);
      for (const hy of [0.34, 0.70]) {
        pushTransformedBox(darkGeos, 0.025, 0.115, 0.21, bx * 1.045, hy, 0);
        pushTransformedBox(aluGeos, 0.018, 0.022, 0.15, bx * 1.055, hy, 0);
      }
      // Side steel rigging link plates & pins
      pushTransformedBox(steelGeos, 0.02, 0.16, 0.085, bx * 1.045, 0.84, 0.34);
      pushTransformedCyl(aluGeos, 0.014, 0.014, 0.05, 7, bx * 1.07, 0.84, 0.34, 0, 0, Math.PI / 2);
    }

    // Recessed Dual 18" Woofer Cones & Aluminum Dustcaps behind Hex Grille
    for (const dy of [0.33, 0.71]) {
      pushTransformedCyl(darkGeos, 0.185, 0.11, 0.072, 16, 0, dy, 0.4, Math.PI / 2, 0, 0);
      const capGeo = new THREE.SphereGeometry(0.058, 10, 6);
      _mat4.makeTranslation(0, dy, 0.422);
      aluGeos.push(prepareGeo(capGeo, _mat4));
    }

    // Perforated Hex-Mesh Steel Front Grille + Twin Recessed Horn Port Perimeter Frames
    pushTransformedBox(grilleGeos, 0.84, 0.72, 0.024, 0, 0.526, 0.434);
    pushTransformedBox(darkGeos, 0.86, 0.05, 0.055, 0, 0.91, 0.425);
    pushTransformedBox(darkGeos, 0.86, 0.05, 0.055, 0, 0.145, 0.425);
    pushTransformedBox(aluGeos, 0.038, 0.72, 0.035, -0.43, 0.526, 0.432);
    pushTransformedBox(aluGeos, 0.038, 0.72, 0.035, 0.43, 0.526, 0.432);
    pushTransformedBox(darkGeos, 0.86, 0.042, 0.04, 0, 0.526, 0.436);

    // Top M20 pole mount socket + Rear Recessed Speakon NL4 Plate & Dual Handles
    pushTransformedCyl(steelGeos, 0.055, 0.055, 0.02, 12, 0, 0.955, 0);
    pushTransformedBox(darkGeos, 0.52, 0.38, 0.022, 0, 0.5, -0.442);
    pushTransformedBox(steelGeos, 0.24, 0.16, 0.018, 0, 0.46, -0.448);
    for (const nx of [-0.05, 0.05]) {
      pushTransformedCyl(darkGeos, 0.02, 0.02, 0.022, 10, nx, 0.46, -0.456, Math.PI / 2, 0, 0);
    }

    // Subtle Front & Rear Green/Blue Power Status LEDs
    pushTransformedBox(ledGeos, 0.032, 0.016, 0.016, 0.38, 0.89, 0.45);
    pushTransformedBox(ledGeos, 0.032, 0.016, 0.016, 0.16, 0.56, -0.462);

    return finalizeTemplate(
      key,
      [
        { material: SHARED_POLYUREA_MAT, geos: polyGeos },
        { material: SHARED_DARK_MAT, geos: darkGeos },
        { material: SHARED_HEX_GRILLE_MAT, geos: grilleGeos },
        { material: SHARED_ALUMINUM_TRUSS_MAT, geos: aluGeos },
        { material: SHARED_STEEL_MAT, geos: steelGeos },
        { material: SHARED_ORANGE_CASTER_MAT, geos: orangeGeos },
        { material: SHARED_SPEAKER_LED_MAT, geos: ledGeos },
      ],
      1,
      1,
      1
    );
  }

  if (data.type === 'monitor_wedge') {
    const redGeos: THREE.BufferGeometry[] = [];
    const grilleGeos: THREE.BufferGeometry[] = [];
    const darkGeos: THREE.BufferGeometry[] = [];
    const aluGeos: THREE.BufferGeometry[] = [];
    const cableGeos: THREE.BufferGeometry[] = [];
    const ledGeos: THREE.BufferGeometry[] = [];
    const wMat = new THREE.Matrix4().makeRotationX(-0.45).setPosition(0, 0.275, 0);
    // Stage Lab Crimson Touring Wedge Enclosure + dark bumper frame & side cheek trim
    redGeos.push(prepareGeo(new THREE.BoxGeometry(0.76, 0.34, 0.54), wMat));
    // Sculpted dual side cheek skids + bottom floor rubber isolators
    for (const sx of [-0.36, 0.36]) {
      for (const fz of [-0.18, 0.18]) {
        pushTransformedBox(darkGeos, 0.06, 0.022, 0.06, sx, 0.011, fz);
      }
    }
    const gMat = new THREE.Matrix4().makeTranslation(0, 0.172, 0).premultiply(wMat);
    grilleGeos.push(prepareGeo(new THREE.BoxGeometry(0.68, 0.036, 0.46), gMat));
    // Protective dark top/bottom front grille trim bars
    for (const fz of [-0.24, 0.24]) {
      const trimMat = new THREE.Matrix4().makeTranslation(0, 0.174, fz).premultiply(wMat);
      darkGeos.push(prepareGeo(new THREE.BoxGeometry(0.72, 0.032, 0.032), trimMat));
    }
    // Inner coaxial 15" woofer cone & tweeter throat visible behind wedge grille
    const coneGeo = new THREE.CylinderGeometry(0.16, 0.09, 0.04, 14);
    const cMat = new THREE.Matrix4().makeTranslation(0, 0.155, 0).premultiply(wMat);
    darkGeos.push(prepareGeo(coneGeo, cMat));
    const capGeo = new THREE.SphereGeometry(0.055, 10, 6);
    const capMat = new THREE.Matrix4().makeTranslation(0, 0.165, 0).premultiply(wMat);
    aluGeos.push(prepareGeo(capGeo, capMat));
    for (const sx of [-0.385, 0.385]) {
      const hMat = new THREE.Matrix4().makeTranslation(sx, 0, 0).premultiply(wMat);
      darkGeos.push(prepareGeo(new THREE.BoxGeometry(0.02, 0.12, 0.18), hMat));
      const barMat = new THREE.Matrix4().makeTranslation(sx * 1.02, 0, 0).premultiply(wMat);
      aluGeos.push(prepareGeo(new THREE.BoxGeometry(0.018, 0.024, 0.14), barMat));
    }
    // Rear recessed dual Neutrik NL4 Speakon plate + copper link jumper loop
    const nlMat = new THREE.Matrix4().makeTranslation(0, -0.02, -0.275).premultiply(wMat);
    darkGeos.push(prepareGeo(new THREE.BoxGeometry(0.22, 0.13, 0.016), nlMat));
    for (const nx of [-0.048, 0.048]) {
      const skMat = new THREE.Matrix4()
        .makeRotationX(Math.PI / 2)
        .setPosition(nx, -0.02, -0.285)
        .premultiply(wMat);
      aluGeos.push(prepareGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 8), skMat));
    }
    const wJumperCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.048, -0.02, -0.295),
      new THREE.Vector3(-0.048, -0.055, -0.33),
      new THREE.Vector3(0.0, -0.072, -0.335),
      new THREE.Vector3(0.048, -0.055, -0.33),
      new THREE.Vector3(0.048, -0.02, -0.295),
    ]);
    cableGeos.push(prepareGeo(new THREE.TubeGeometry(wJumperCurve, 8, 0.0075, 6, false), wMat));

    const lMat = new THREE.Matrix4().makeTranslation(0.31, 0.18, 0.21).premultiply(wMat);
    ledGeos.push(prepareGeo(new THREE.BoxGeometry(0.022, 0.012, 0.012), lMat));
    return finalizeTemplate(
      key,
      [
        { material: SHARED_TOURING_RED_MAT, geos: redGeos },
        { material: SHARED_HEX_GRILLE_MAT, geos: grilleGeos },
        { material: SHARED_DARK_MAT, geos: darkGeos },
        { material: SHARED_BRUSHED_ALU_MAT, geos: aluGeos },
        { material: SHARED_COPPER_CABLE_MAT, geos: cableGeos },
        { material: SHARED_SPEAKER_LED_MAT, geos: ledGeos },
      ],
      1,
      1,
      1
    );
  }

  return null;
}
