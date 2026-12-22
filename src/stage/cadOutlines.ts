import * as THREE from 'three';

export const CAD_OUTLINE_DEFAULT_THRESHOLD_DEG = 28;

// Global O(1) toggle for all non-batched LineSegments and instanced batch CAD edge lines.
export const SHARED_CAD_OUTLINE_LINE_MAT = new THREE.LineBasicMaterial({
  color: 0x0f172a,
  transparent: true,
  opacity: 0.62,
  depthWrite: false,
});

export const SHARED_CAD_OUTLINE_UNIFORMS = {
  uVisible: { value: 1.0 },
  uColor: { value: new THREE.Color(0x0f172a) },
  uOpacity: { value: 0.64 },
};

let currentCadOutlinesVisible = true;

export function setGlobalCadOutlinesVisible(visible: boolean): void {
  currentCadOutlinesVisible = visible;
  SHARED_CAD_OUTLINE_LINE_MAT.visible = visible;
  SHARED_CAD_OUTLINE_UNIFORMS.uVisible.value = visible ? 1.0 : 0.0;
}

export function getGlobalCadOutlinesVisible(): boolean {
  return currentCadOutlinesVisible;
}

/**
 * Pure helper: computes a single non-indexed line-segment BufferGeometry containing crisp CAD
 * silhouette & crease edges across one or more mesh BufferGeometries.
 */
export function buildMergedOutlineGeometry(
  geometries: readonly THREE.BufferGeometry[],
  thresholdAngle = CAD_OUTLINE_DEFAULT_THRESHOLD_DEG
): THREE.BufferGeometry | null {
  const edgeBuffers: Float32Array[] = [];
  let totalFloats = 0;

  for (let i = 0; i < geometries.length; i++) {
    const src = geometries[i];
    if (!src || !src.attributes?.position || src.attributes.position.count < 3) continue;
    const edges = new THREE.EdgesGeometry(src, thresholdAngle);
    const pos = edges.attributes.position;
    if (pos && pos.count >= 2) {
      const arr = pos.array instanceof Float32Array ? pos.array.slice() : new Float32Array(pos.array);
      edgeBuffers.push(arr);
      totalFloats += arr.length;
    }
    edges.dispose();
  }

  if (totalFloats === 0) return null;

  const combined = new Float32Array(totalFloats);
  let offset = 0;
  for (let i = 0; i < edgeBuffers.length; i++) {
    combined.set(edgeBuffers[i], offset);
    offset += edgeBuffers[i].length;
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(combined, 3));
  out.computeBoundingSphere();
  return out;
}

const INSTANCED_LINE_VERT = /* glsl */ `
attribute vec4 aInstCol0;
attribute vec4 aInstCol1;
attribute vec4 aInstCol2;
attribute vec4 aInstCol3;

uniform float uVisible;

void main() {
  if (uVisible < 0.5) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    return;
  }
  mat4 instMat = mat4(aInstCol0, aInstCol1, aInstCol2, aInstCol3);
  vec4 worldPos = modelMatrix * instMat * vec4(position, 1.0);
  vec4 viewPos = viewMatrix * worldPos;
  // Bounded view-space nudge (1.5mm..14mm) keeps CAD edges crisp without pulling rear trusses through LED walls at range
  float camDist = max(0.5, length(viewPos.xyz));
  float nudge = clamp(camDist * 0.00045, 0.0015, 0.014);
  viewPos.xyz += (-viewPos.xyz / camDist) * nudge;
  gl_Position = projectionMatrix * viewPos;
}
`;

const INSTANCED_LINE_FRAG = /* glsl */ `
uniform float uVisible;
uniform vec3 uColor;
uniform float uOpacity;

void main() {
  if (uVisible < 0.5) discard;
  gl_FragColor = vec4(uColor, uOpacity);
}
`;

export interface InstancedCadOutlineBatch {
  lines: THREE.LineSegments;
  setMatrixAt: (index: number, matrix: THREE.Matrix4) => void;
  setCount: (count: number) => void;
  dispose: () => void;
}

export function createInstancedCadOutlineBatch(
  edgeGeometry: THREE.BufferGeometry,
  capacity: number
): InstancedCadOutlineBatch {
  const instGeo = new THREE.InstancedBufferGeometry();
  const posAttr = edgeGeometry.attributes.position;
  instGeo.setAttribute('position', posAttr);
  instGeo.instanceCount = 0;

  const cap = Math.max(1, capacity);
  const col0Data = new Float32Array(cap * 4);
  const col1Data = new Float32Array(cap * 4);
  const col2Data = new Float32Array(cap * 4);
  const col3Data = new Float32Array(cap * 4);

  const aInstCol0 = new THREE.InstancedBufferAttribute(col0Data, 4);
  const aInstCol1 = new THREE.InstancedBufferAttribute(col1Data, 4);
  const aInstCol2 = new THREE.InstancedBufferAttribute(col2Data, 4);
  const aInstCol3 = new THREE.InstancedBufferAttribute(col3Data, 4);

  aInstCol0.setUsage(THREE.DynamicDrawUsage);
  aInstCol1.setUsage(THREE.DynamicDrawUsage);
  aInstCol2.setUsage(THREE.DynamicDrawUsage);
  aInstCol3.setUsage(THREE.DynamicDrawUsage);

  instGeo.setAttribute('aInstCol0', aInstCol0);
  instGeo.setAttribute('aInstCol1', aInstCol1);
  instGeo.setAttribute('aInstCol2', aInstCol2);
  instGeo.setAttribute('aInstCol3', aInstCol3);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uVisible: SHARED_CAD_OUTLINE_UNIFORMS.uVisible,
      uColor: SHARED_CAD_OUTLINE_UNIFORMS.uColor,
      uOpacity: SHARED_CAD_OUTLINE_UNIFORMS.uOpacity,
    },
    vertexShader: INSTANCED_LINE_VERT,
    fragmentShader: INSTANCED_LINE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
  });

  const lines = new THREE.LineSegments(instGeo, mat);
  lines.frustumCulled = false;
  lines.userData.isCadOutline = true;
  lines.userData.excludeFromBounds = true;
  lines.raycast = () => {};

  return {
    lines,
    setMatrixAt(index: number, matrix: THREE.Matrix4) {
      const e = matrix.elements;
      const o = index * 4;
      col0Data[o] = e[0];
      col0Data[o + 1] = e[1];
      col0Data[o + 2] = e[2];
      col0Data[o + 3] = e[3];

      col1Data[o] = e[4];
      col1Data[o + 1] = e[5];
      col1Data[o + 2] = e[6];
      col1Data[o + 3] = e[7];

      col2Data[o] = e[8];
      col2Data[o + 1] = e[9];
      col2Data[o + 2] = e[10];
      col2Data[o + 3] = e[11];

      col3Data[o] = e[12];
      col3Data[o + 1] = e[13];
      col3Data[o + 2] = e[14];
      col3Data[o + 3] = e[15];
    },
    setCount(count: number) {
      instGeo.instanceCount = count;
      aInstCol0.needsUpdate = true;
      aInstCol1.needsUpdate = true;
      aInstCol2.needsUpdate = true;
      aInstCol3.needsUpdate = true;
    },
    dispose() {
      instGeo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Attaches crisp CAD edge outlines to every solid non-decorative Mesh beneath a hero/rigging group.
 * Shares SHARED_CAD_OUTLINE_LINE_MAT so toggling outlines between Builder & Show mode is O(1).
 */
export function attachGroupCadOutlines(
  root: THREE.Object3D,
  disposables: Array<{ dispose: () => void }>,
  thresholdAngle = CAD_OUTLINE_DEFAULT_THRESHOLD_DEG
): void {
  const targets: THREE.Mesh[] = [];
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.userData?.excludeFromBounds || obj.userData?.isCollider || obj.userData?.isCadOutline) {
      return;
    }
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.transparent && mat.blending === THREE.AdditiveBlending) {
      return;
    }
    // Skip very small decorative spheres / LEDs (< 12 vertices) or plain 2-tri planes (e.g. OLED stickers)
    const pos = obj.geometry?.attributes?.position;
    if (!pos || pos.count <= 4) return;
    targets.push(obj);
  });

  for (let i = 0; i < targets.length; i++) {
    const mesh = targets[i];
    const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, thresholdAngle);
    if (!edgeGeo.attributes.position || edgeGeo.attributes.position.count === 0) {
      edgeGeo.dispose();
      continue;
    }
    const lines = new THREE.LineSegments(edgeGeo, SHARED_CAD_OUTLINE_LINE_MAT);
    lines.userData.isCadOutline = true;
    lines.userData.excludeFromBounds = true;
    lines.raycast = () => {};
    mesh.add(lines);
    disposables.push(edgeGeo);
  }
}
