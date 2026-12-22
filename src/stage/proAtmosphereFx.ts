import * as THREE from 'three';
import type {
  AudioMetrics,
  CameraPresetId,
  ConsoleState,
  GoboPatternId,
  VenueSurroundingId,
  WristbandModeId,
} from '../types/stage';

// ---------------------------------------------------------------------------
// Pure, headless-testable helpers
// ---------------------------------------------------------------------------

export interface WristbandSample {
  intensity: number; // 0..1
  colorMix: number;  // 0 = primary, 1 = secondary
}

/**
 * Evaluates a single Coldplay-style stadium LED wristband at arena coords `(x, z)`.
 */
export function evaluateWristbandPattern(
  mode: WristbandModeId,
  x: number,
  z: number,
  time: number,
  beatPulse: number
): WristbandSample {
  if (mode === 'off') return { intensity: 0, colorMix: 0 };

  const beat = Math.max(0, Math.min(1, beatPulse));

  if (mode === 'wave') {
    const wave = 0.5 + 0.5 * Math.sin(x * 0.26 - time * 2.9 + z * 0.12);
    const shimmer = 0.5 + 0.5 * Math.sin(x * 1.9 + z * 2.3 + time * 4.5);
    const intensity = Math.max(0, Math.min(1, 0.22 + wave * 0.62 + beat * 0.22 + shimmer * 0.08));
    const colorMix = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.cos(x * 0.14 - time * 1.4)));
    return { intensity, colorMix };
  }

  if (mode === 'ripple') {
    const dist = Math.hypot(x, z - 6.0);
    const ring = 0.5 + 0.5 * Math.sin(dist * 0.65 - time * 4.2);
    const sharp = Math.pow(ring, 1.8);
    return {
      intensity: Math.max(0, Math.min(1, 0.18 + sharp * 0.68 + beat * 0.24)),
      colorMix: Math.max(0, Math.min(1, (Math.sin(dist * 0.22 - time * 1.8) + 1) * 0.5)),
    };
  }

  if (mode === 'heart') {
    // Classic implicit heart curve centered on the audience pit (0, 14.5)
    const hx = x / 10.5;
    const hz = -(z - 14.8) / 7.5;
    const scale = 1.0 + beat * 0.14;
    const sx = hx / scale;
    const sz = hz / scale;
    const eq = Math.pow(sx * sx + sz * sz - 1, 3) - sx * sx * sz * sz * sz;
    const inside = eq <= 0;
    const rim = Math.exp(-Math.abs(eq) * 5.2);
    const intensity = inside
      ? Math.max(0, Math.min(1, 0.55 + rim * 0.35 + beat * 0.25))
      : Math.max(0, Math.min(1, 0.08 + rim * 0.35));
    return {
      intensity,
      colorMix: inside ? 1 : 0,
    };
  }

  // beat_pulse
  const twinkle = 0.5 + 0.5 * Math.sin(x * 3.7 + z * 5.1 + time * 6.5);
  return {
    intensity: Math.max(0, Math.min(1, 0.25 + beat * 0.68 + twinkle * 0.15)),
    colorMix: Math.max(0, Math.min(1, twinkle * 0.7 + beat * 0.3)),
  };
}

export interface TimeOfDaySkySample {
  bgHex: number;
  fogHex: number;
  sunY: number;
  sunZ: number;
  sunColorHex: number;
  sunIntensity: number;
  ambientSkyHex: number;
  ambientGroundHex: number;
  ambientIntensity: number;
  starOpacity: number;
  isDaylight: boolean;
}

function lerpChannel(a: number, b: number, t: number): number {
  return Math.round(a + (b - a) * t);
}

function lerpHex(hexA: number, hexB: number, t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const ar = (hexA >> 16) & 255;
  const ag = (hexA >> 8) & 255;
  const ab = hexA & 255;
  const br = (hexB >> 16) & 255;
  const bg = (hexB >> 8) & 255;
  const bb = hexB & 255;
  return (lerpChannel(ar, br, c) << 16) | (lerpChannel(ag, bg, c) << 8) | lerpChannel(ab, bb, c);
}

/**
 * Smooth Day (0.0) -> Golden Hour (0.42) -> Magenta Dusk (0.68) -> Midnight (1.0) interpolator.
 */
export function evaluateTimeOfDaySky(t01: number): TimeOfDaySkySample {
  const t = Math.max(0, Math.min(1, Number.isFinite(t01) ? t01 : 1));

  const stops: Array<{
    t: number;
    bg: number;
    fog: number;
    sun: number;
    ambSky: number;
    ambGnd: number;
    sunInt: number;
    ambInt: number;
    star: number;
  }> = [
    {
      t: 0.0,
      bg: 0x3b7bc4,
      fog: 0x7cb0e0,
      sun: 0xfff4d6,
      ambSky: 0x93c5fd,
      ambGnd: 0x334155,
      sunInt: 1.55,
      ambInt: 0.92,
      star: 0.0,
    },
    {
      t: 0.42,
      bg: 0xc96b3b,
      fog: 0xe38b4f,
      sun: 0xffb347,
      ambSky: 0xfdba74,
      ambGnd: 0x3b2316,
      sunInt: 1.35,
      ambInt: 0.64,
      star: 0.06,
    },
    {
      t: 0.68,
      bg: 0x2a183b,
      fog: 0x5c264a,
      sun: 0xff5e6c,
      ambSky: 0xc084fc,
      ambGnd: 0x1e1326,
      sunInt: 0.62,
      ambInt: 0.34,
      star: 0.45,
    },
    {
      t: 1.0,
      bg: 0x03050a,
      fog: 0x050812,
      sun: 0xcbd5e1,
      ambSky: 0x1e293b,
      ambGnd: 0x04060a,
      sunInt: 0.16,
      ambInt: 0.12,
      star: 0.95,
    },
  ];

  let a = stops[0];
  let b = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i].t && t <= stops[i + 1].t) {
      a = stops[i];
      b = stops[i + 1];
      break;
    }
  }
  const span = Math.max(1e-4, b.t - a.t);
  const k = (t - a.t) / span;

  // Sun arcs from high sky (+240m) down behind the distant horizon (y = 26m at dusk), moon rises softly at night
  const sunY = t <= 0.78 ? 240 - (t / 0.78) * 214 : 26 + ((t - 0.78) / 0.22) * 140;
  const sunZ = -390;

  return {
    bgHex: lerpHex(a.bg, b.bg, k),
    fogHex: lerpHex(a.fog, b.fog, k),
    sunY,
    sunZ,
    sunColorHex: lerpHex(a.sun, b.sun, k),
    sunIntensity: a.sunInt + (b.sunInt - a.sunInt) * k,
    ambientSkyHex: lerpHex(a.ambSky, b.ambSky, k),
    ambientGroundHex: lerpHex(a.ambGnd, b.ambGnd, k),
    ambientIntensity: a.ambInt + (b.ambInt - a.ambInt) * k,
    starOpacity: a.star + (b.star - a.star) * k,
    isDaylight: t < 0.56,
  };
}

/**
 * Pure vertical wave offset (in meters) for Kinetic Winch Wave Height Automation.
 */
export function evaluateKineticWaveOffset(
  gx: number,
  gz: number,
  time: number,
  speed: number,
  amplitude = 0.85,
  bass = 0
): number {
  const sp = 0.6 + Math.max(0, Math.min(2, speed)) * 2.1;
  const phase = gx * 0.42 + gz * 0.35 - time * sp;
  const ripple = Math.sin(phase) * 0.7 + Math.cos(gx * 0.22 - gz * 0.28 + time * sp * 0.65) * 0.3;
  const boost = 1 + Math.max(0, Math.min(1, bass)) * 0.42;
  return ripple * amplitude * boost;
}

const AUTO_CAM_SEQUENCE: CameraPresetId[] = ['front', 'crowd', 'dj', 'rail'];

export function selectNextAutoCamPreset(current: CameraPresetId, step = 1): CameraPresetId {
  const idx = AUTO_CAM_SEQUENCE.indexOf(current);
  const base = idx === -1 ? 0 : idx;
  const next = (base + step + AUTO_CAM_SEQUENCE.length * 4) % AUTO_CAM_SEQUENCE.length;
  return AUTO_CAM_SEQUENCE[next];
}

/**
 * Pure distance-based 3D spatial audio curve (simulates outdoor air absorption + sub proximity).
 */
export function computeSpatialAudioParams(camDistMeters: number): {
  gainMul: number;
  lowpassHz: number;
  bassBoostDb: number;
} {
  const d = Math.max(0, Math.min(90, Number.isFinite(camDistMeters) ? camDistMeters : 14));
  // Reference listening distance ~12m = full presence
  const nearFactor = Math.max(0, Math.min(1, 1 - (d - 4) / 22));
  const farNorm = Math.max(0, Math.min(1, (d - 10) / 50));
  const gainMul = Math.max(0.28, Math.min(1.08, 1.04 - farNorm * 0.66));
  const lowpassHz = Math.round(18000 - farNorm * 14200);
  const bassBoostDb = Math.round((nearFactor * 4.5 - farNorm * 2.5) * 10) / 10;
  return { gainMul, lowpassHz, bassBoostDb };
}

// ---------------------------------------------------------------------------
// Node-safe procedural canvas texture helpers
// ---------------------------------------------------------------------------

function makeFallbackTexture(): THREE.DataTexture {
  const data = new Uint8Array([255, 255, 255, 255]);
  const tex = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

function createGoboTexture(pattern: Exclude<GoboPatternId, 'none'>): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackTexture();
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture();

  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const cy = size / 2;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';

  if (pattern === 'star') {
    const spikes = 7;
    const outer = 104;
    const inner = 42;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / spikes - Math.PI / 2;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
  } else if (pattern === 'rings') {
    for (const r of [24, 54, 84, 108]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.lineWidth = r === 108 ? 6 : 8;
      ctx.setLineDash(r === 54 || r === 84 ? [22, 14] : []);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else if (pattern === 'triangles') {
    for (const rot of [0, Math.PI]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
        const px = Math.cos(a) * 102;
        const py = Math.sin(a) * 102;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.restore();
    }
  } else if (pattern === 'grid') {
    for (let gx = -3; gx <= 3; gx++) {
      for (let gy = -3; gy <= 3; gy++) {
        const px = cx + gx * 30;
        const py = cy + gy * 30;
        if (Math.hypot(px - cx, py - cy) > 106) continue;
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // radial
    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const a = (i * Math.PI * 2) / rays;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 20, cy + Math.sin(a) * 20);
      ctx.lineTo(cx + Math.cos(a) * 110, cy + Math.sin(a) * 110);
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft circular vignette mask so edges never square off
  ctx.globalCompositeOperation = 'destination-in';
  const grad = ctx.createRadialGradient(cx, cy, 78, cx, cy, 124);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function createCityWindowTexture(): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackTexture();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture();

  // Deep architectural curtain-wall glass base
  ctx.fillStyle = '#09101c';
  ctx.fillRect(0, 0, 256, 512);

  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  // Horizontal structural spandrel slabs & vertical aluminum mullions
  ctx.fillStyle = '#141d2e';
  for (let y = 0; y < 512; y += 16) {
    ctx.fillRect(0, y, 256, 4);
  }
  ctx.fillStyle = '#162033';
  for (let x = 0; x < 256; x += 16) {
    ctx.fillRect(x, 0, 2, 512);
  }

  for (let row = 0; row < 32; row++) {
    const y = row * 16 + 5;
    // Mechanical / structural louver band every 14 floors
    if (row === 13 || row === 27) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, row * 16, 256, 16);
      continue;
    }
    const floorLitBias = rand();
    for (let col = 0; col < 16; col++) {
      const r = rand();
      if (r < 0.34 - floorLitBias * 0.14) continue;
      if (r > 0.91) ctx.fillStyle = '#38bdf8';
      else if (r > 0.72) ctx.fillStyle = '#fde68a';
      else if (r > 0.52) ctx.fillStyle = '#fed7aa';
      else ctx.fillStyle = '#cbd5e1';
      ctx.globalAlpha = 0.25 + rand() * 0.68;
      ctx.fillRect(col * 16 + 3, y, 11, 9);
    }
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

function createStadiumSeatingTexture(): THREE.Texture {
  if (typeof document === 'undefined') return makeFallbackTexture();
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return makeFallbackTexture();

  ctx.fillStyle = '#1e293b';
  ctx.fillRect(0, 0, 256, 256);

  // Horizontal concrete tiers & stadium seating rows
  for (let y = 0; y < 256; y += 8) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, y, 256, 2);
    ctx.fillStyle = y % 16 === 0 ? '#1e3a5f' : '#264b77';
    ctx.fillRect(0, y + 2, 256, 5);
  }

  // Radial concrete vomitory stairways with subtle yellow safety nosing
  for (let x = 0; x < 256; x += 64) {
    ctx.fillStyle = '#334155';
    ctx.fillRect(x, 0, 10, 256);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(x + 1, 0, 1, 256);
    ctx.fillRect(x + 8, 0, 1, 256);
    for (let y = 0; y < 256; y += 8) {
      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(x + 2, y + 1, 6, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 4);
  tex.needsUpdate = true;
  return tex;
}

function buildSculptedMassifGeometry(
  radius: number,
  height: number,
  radialSegments: number,
  heightSegments: number,
  seed: number,
  snowThreshold = 0.72,
  meadowColorHex = 0x1d2b24,
  graniteColorHex = 0x354252,
  snowColorHex = 0xcbd5e1
): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, radialSegments, heightSegments, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const meadowCol = new THREE.Color(meadowColorHex);
  const graniteCol = new THREE.Color(graniteColorHex);
  const snowCol = new THREE.Color(snowColorHex);
  const tmpCol = new THREE.Color();

  const leanX = Math.cos(seed * 1.13) * radius * 0.16;
  const leanZ = Math.sin(seed * 0.87) * radius * 0.16;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const hNorm = Math.max(0, Math.min(1, (y + height * 0.5) / height));
    const angle = Math.atan2(z, x);

    // Multi-harmonic ridged noise for authentic alpine buttresses & gullies
    const ridgeA = 1 - Math.abs(Math.sin(angle * 2.5 + seed));
    const ridgeB = Math.sin(angle * 4 - seed * 1.7) * 0.18 + Math.cos(angle * 7 + seed * 2.3 + hNorm * 3.8) * 0.1;
    const ridgeNoise = (ridgeA - 0.45) * 0.34 + ridgeB;

    const radialDist = Math.hypot(x, z);
    if (radialDist > 0.01 && hNorm > 0.02) {
      const flare = 1 + ridgeNoise * (1 - hNorm * 0.42) + (1 - hNorm) * 0.22;
      x *= flare;
      z *= flare;
      y += ridgeNoise * height * 0.12 * Math.sin(hNorm * Math.PI);
    }

    // Natural asymmetric peak lean & sub-ridge shaping
    x += leanX * hNorm * hNorm;
    z += leanZ * hNorm * hNorm;

    // Clamp base cleanly near ground level
    if (hNorm <= 0.02) {
      y = -height * 0.5;
    }

    pos.setXYZ(i, x, y, z);

    const snowJitter = snowThreshold + Math.sin(angle * 5 + seed * 1.3) * 0.09 - ridgeA * 0.05;
    if (hNorm >= snowJitter) {
      const t = Math.min(1, (hNorm - snowJitter) / 0.14);
      tmpCol.copy(graniteCol).lerp(snowCol, t);
    } else if (hNorm >= 0.2) {
      const t = (hNorm - 0.2) / Math.max(0.05, snowJitter - 0.2);
      tmpCol.copy(meadowCol).lerp(graniteCol, t);
    } else {
      tmpCol.copy(meadowCol);
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}


// ---------------------------------------------------------------------------
// Main 3D Atmosphere & Crowd FX Controller
// ---------------------------------------------------------------------------

export interface ProAtmosphereFxController {
  root: THREE.Group;
  getActiveSurrounding: () => VenueSurroundingId;
  getSunSkySample: () => TimeOfDaySkySample | null;
  update: (
    time: number,
    delta: number,
    cState: ConsoleState,
    audio: AudioMetrics,
    primaryColor: THREE.Color,
    secondaryColor: THREE.Color
  ) => TimeOfDaySkySample | null;
  dispose: () => void;
}

const WRISTBAND_COUNT = 1200;
const WATERFALL_COUNT = 600;
const STREAMER_COUNT = 240;
const BALLOON_COUNT = 14;
const GOBO_POOL_COUNT = 6;

export function createProAtmosphereFx(
  scene: THREE.Scene,
  glowTexture: THREE.Texture
): ProAtmosphereFxController {
  const root = new THREE.Group();
  root.userData.excludeFromBounds = true;
  scene.add(root);

  const sharedDisposables: Array<{ dispose: () => void }> = [];

  // Deterministic pseudo-random helper for clean repeatable layouts
  let rng = 918273;
  const nextRand = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 0xffffffff;
  };

  // =========================================================================
  // 1. Stadium LED Wristbands (Coldplay-style audience glow matrix)
  // =========================================================================
  const wbGeo = new THREE.SphereGeometry(0.052, 6, 5);
  const wbMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.94,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  sharedDisposables.push(wbGeo, wbMat);

  const wbMesh = new THREE.InstancedMesh(wbGeo, wbMat, WRISTBAND_COUNT);
  wbMesh.frustumCulled = false;
  wbMesh.visible = false;
  wbMesh.renderOrder = 4;
  wbMesh.userData.excludeFromBounds = true;

  const wbBaseX = new Float32Array(WRISTBAND_COUNT);
  const wbBaseY = new Float32Array(WRISTBAND_COUNT);
  const wbBaseZ = new Float32Array(WRISTBAND_COUNT);
  const wbPhase = new Float32Array(WRISTBAND_COUNT);
  const wbDummy = new THREE.Object3D();
  const wbCol = new THREE.Color();

  for (let i = 0; i < WRISTBAND_COUNT; i++) {
    // Organic dense curved fan across the audience pit & wings
    const row = Math.floor(i / 40);
    const colIdx = i % 40;
    const spreadX = (colIdx / 39 - 0.5) * (36 + row * 0.45) + (nextRand() - 0.5) * 0.9;
    const depthZ = 4.6 + (row / 29) * 21.5 + (nextRand() - 0.5) * 0.7;
    wbBaseX[i] = spreadX;
    wbBaseY[i] = 1.05 + nextRand() * 0.52;
    wbBaseZ[i] = depthZ;
    wbPhase[i] = nextRand() * Math.PI * 2;
    wbDummy.position.set(spreadX, wbBaseY[i], depthZ);
    wbDummy.scale.setScalar(1);
    wbDummy.updateMatrix();
    wbMesh.setMatrixAt(i, wbDummy.matrix);
    wbMesh.setColorAt(i, wbCol.setRGB(0.1, 0.9, 1.0));
  }
  wbMesh.instanceMatrix.needsUpdate = true;
  if (wbMesh.instanceColor) wbMesh.instanceColor.needsUpdate = true;
  root.add(wbMesh);

  // =========================================================================
  // 2. Waterfall Pyro Sparks (cascading molten curtain from overhead truss)
  // =========================================================================
  const wfPos = new Float32Array(WATERFALL_COUNT * 3);
  const wfVelY = new Float32Array(WATERFALL_COUNT);
  const wfDriftX = new Float32Array(WATERFALL_COUNT);
  const wfColor = new Float32Array(WATERFALL_COUNT * 3);
  for (let i = 0; i < WATERFALL_COUNT; i++) {
    const i3 = i * 3;
    wfPos[i3] = (nextRand() - 0.5) * 16.5;
    wfPos[i3 + 1] = 0.2 + nextRand() * 9.0;
    wfPos[i3 + 2] = -5.6 + (nextRand() - 0.5) * 0.8;
    wfVelY[i] = 2.6 + nextRand() * 3.8;
    wfDriftX[i] = (nextRand() - 0.5) * 0.75;
    const warm = nextRand();
    wfColor[i3] = 1.0;
    wfColor[i3 + 1] = 0.62 + warm * 0.34;
    wfColor[i3 + 2] = 0.14 + warm * 0.35;
  }
  const wfGeo = new THREE.BufferGeometry();
  wfGeo.setAttribute('position', new THREE.BufferAttribute(wfPos, 3));
  wfGeo.setAttribute('color', new THREE.BufferAttribute(wfColor, 3));
  const wfMat = new THREE.PointsMaterial({
    size: 0.42,
    map: glowTexture,
    vertexColors: true,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  sharedDisposables.push(wfGeo, wfMat);
  const wfPoints = new THREE.Points(wfGeo, wfMat);
  wfPoints.frustumCulled = false;
  wfPoints.visible = false;
  wfPoints.renderOrder = 6;
  root.add(wfPoints);

  // =========================================================================
  // 3. Metallic Streamers Burst (gold / silver / cyan fluttering ribbons)
  // =========================================================================
  const stGeo = new THREE.PlaneGeometry(0.06, 1.45);
  const stMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.95,
    toneMapped: false,
  });
  sharedDisposables.push(stGeo, stMat);
  const stMesh = new THREE.InstancedMesh(stGeo, stMat, STREAMER_COUNT);
  stMesh.frustumCulled = false;
  stMesh.visible = false;
  stMesh.renderOrder = 5;

  const stPx = new Float32Array(STREAMER_COUNT);
  const stPy = new Float32Array(STREAMER_COUNT);
  const stPz = new Float32Array(STREAMER_COUNT);
  const stVx = new Float32Array(STREAMER_COUNT);
  const stVy = new Float32Array(STREAMER_COUNT);
  const stVz = new Float32Array(STREAMER_COUNT);
  const stRot = new Float32Array(STREAMER_COUNT);
  const stSpin = new Float32Array(STREAMER_COUNT);
  const stDummy = new THREE.Object3D();
  const stPalette = [0xfbbf24, 0xfef08a, 0xe2e8f0, 0x38bdf8, 0xf472b6];
  const stTmpCol = new THREE.Color();
  for (let i = 0; i < STREAMER_COUNT; i++) {
    stTmpCol.setHex(stPalette[i % stPalette.length]);
    stMesh.setColorAt(i, stTmpCol);
  }
  if (stMesh.instanceColor) stMesh.instanceColor.needsUpdate = true;
  root.add(stMesh);

  let lastStreamersSeq = 0;
  let streamerLife = 0;

  function triggerStreamersBurst() {
    streamerLife = 6.5;
    for (let i = 0; i < STREAMER_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const cannonX = side * (3.5 + nextRand() * 6.5);
      stPx[i] = cannonX;
      stPy[i] = 2.4 + nextRand() * 1.2;
      stPz[i] = 0.5 + (nextRand() - 0.5) * 2.0;
      stVx[i] = -side * (1.2 + nextRand() * 4.5) + (nextRand() - 0.5) * 4.5;
      stVy[i] = 8.5 + nextRand() * 7.5;
      stVz[i] = 3.5 + nextRand() * 8.5;
      stRot[i] = nextRand() * Math.PI * 2;
      stSpin[i] = (nextRand() - 0.5) * 7.0;
    }
    stMesh.visible = true;
  }

  // =========================================================================
  // 4. Giant Glowing Arena Balloons (bouncing over the crowd)
  // =========================================================================
  const balloonGroup = new THREE.Group();
  balloonGroup.visible = false;
  root.add(balloonGroup);

  const balloonGeo = new THREE.SphereGeometry(0.78, 16, 12);
  sharedDisposables.push(balloonGeo);
  interface BalloonEntry {
    mesh: THREE.Mesh;
    mat: THREE.MeshStandardMaterial;
    baseX: number;
    baseZ: number;
    radiusX: number;
    radiusZ: number;
    speed: number;
    phase: number;
    useSecondary: boolean;
  }
  const balloons: BalloonEntry[] = [];
  for (let i = 0; i < BALLOON_COUNT; i++) {
    const mat = new THREE.MeshStandardMaterial({
      color: i % 2 === 0 ? 0x38bdf8 : 0xf472b6,
      emissive: i % 2 === 0 ? 0x0ea5e9 : 0xe11d48,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.08,
      transparent: true,
      opacity: 0.86,
    });
    sharedDisposables.push(mat);
    const mesh = new THREE.Mesh(balloonGeo, mat);
    const scale = 0.82 + nextRand() * 0.58;
    mesh.scale.setScalar(scale);
    balloonGroup.add(mesh);
    balloons.push({
      mesh,
      mat,
      baseX: (i / (BALLOON_COUNT - 1) - 0.5) * 24 + (nextRand() - 0.5) * 2.5,
      baseZ: 7.5 + nextRand() * 14.0,
      radiusX: 1.6 + nextRand() * 2.4,
      radiusZ: 1.2 + nextRand() * 2.2,
      speed: 0.55 + nextRand() * 0.65,
      phase: nextRand() * Math.PI * 2,
      useSecondary: i % 2 === 1,
    });
  }

  // =========================================================================
  // 5. Moving-Head Gobo Floor Projections
  // =========================================================================
  const goboGroup = new THREE.Group();
  goboGroup.visible = false;
  root.add(goboGroup);

  const goboTextures: Partial<Record<Exclude<GoboPatternId, 'none'>, THREE.Texture>> = {};
  const goboPlaneGeo = new THREE.PlaneGeometry(7.2, 7.2);
  goboPlaneGeo.rotateX(-Math.PI / 2);
  sharedDisposables.push(goboPlaneGeo);

  const goboEntries: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }> = [];
  for (let i = 0; i < GOBO_POOL_COUNT; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    sharedDisposables.push(mat);
    const mesh = new THREE.Mesh(goboPlaneGeo, mat);
    mesh.position.set(0, 0.038 + i * 0.002, 8);
    mesh.renderOrder = 2;
    goboGroup.add(mesh);
    goboEntries.push({ mesh, mat, phase: (i / GOBO_POOL_COUNT) * Math.PI * 2 });
  }
  let activeGoboPattern: GoboPatternId = 'none';

  // =========================================================================
  // 6. Dynamic Sun / Moon Disc + Starfield + Key Directional Light
  // =========================================================================
  const celestialGroup = new THREE.Group();
  celestialGroup.visible = false;
  root.add(celestialGroup);

  const sunDiscGeo = new THREE.SphereGeometry(22, 20, 16);
  const sunDiscMat = new THREE.MeshBasicMaterial({
    color: 0xffc86b,
    fog: false,
    toneMapped: false,
  });
  const sunHaloGeo = new THREE.PlaneGeometry(140, 140);
  const sunHaloMat = new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: 0xff8c42,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  sharedDisposables.push(sunDiscGeo, sunDiscMat, sunHaloGeo, sunHaloMat);
  const sunDisc = new THREE.Mesh(sunDiscGeo, sunDiscMat);
  const sunHalo = new THREE.Mesh(sunHaloGeo, sunHaloMat);
  celestialGroup.add(sunDisc, sunHalo);

  const sunKeyLight = new THREE.DirectionalLight(0xffcf88, 0);
  sunKeyLight.position.set(0, 110, -140);
  celestialGroup.add(sunKeyLight);

  // Subtle upper sky starfield dome for twilight / dusk / night
  const starCount = 420;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = nextRand() * Math.PI * 2;
    const phi = nextRand() * Math.PI * 0.42;
    const r = 410;
    starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    starPos[i * 3 + 1] = Math.cos(phi) * r * 0.72 + 48;
    starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
  const starMat = new THREE.PointsMaterial({
    color: 0xe2e8f0,
    size: 1.85,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
    toneMapped: false,
  });
  sharedDisposables.push(starGeo, starMat);
  const starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  celestialGroup.add(starPoints);

  // =========================================================================
  // 7. Surrounding Venue Shells (built on-demand & disposed on switch)
  // =========================================================================
  const venueGroup = new THREE.Group();
  root.add(venueGroup);
  let activeSurrounding: VenueSurroundingId = 'none';
  let venueDisposables: Array<{ dispose: () => void }> = [];

  function clearVenueShell() {
    while (venueGroup.children.length > 0) {
      venueGroup.remove(venueGroup.children[0]);
    }
    for (const d of venueDisposables) d.dispose();
    venueDisposables = [];
  }

  function buildVenueShell(id: VenueSurroundingId) {
    clearVenueShell();
    activeSurrounding = id;
    if (id === 'none') return;

    // -------------------------------------------------------------------------
    // 1. STADIUM — UEFA / Olympic-Scale Concert Arena (~256m outer diameter, 58m pylons)
    //    Clears the entire 120m x 120m buildable grid (corner radius 84.85m < 88m inner bowl)
    // -------------------------------------------------------------------------
    if (id === 'stadium') {
      const seatTex = createStadiumSeatingTexture();
      const concreteMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.82,
        metalness: 0.14,
      });
      const darkConcMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        roughness: 0.86,
        metalness: 0.12,
      });
      const seatMat = new THREE.MeshStandardMaterial({
        color: 0x94a3b8,
        map: seatTex,
        roughness: 0.76,
        metalness: 0.1,
        side: THREE.DoubleSide,
      });
      const steelMat = new THREE.MeshStandardMaterial({
        color: 0xcbd5e1,
        roughness: 0.34,
        metalness: 0.68,
      });
      const glassMat = new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x1e3a5f,
        emissiveIntensity: 0.38,
        roughness: 0.16,
        metalness: 0.72,
        side: THREE.DoubleSide,
      });
      const canopyMat = new THREE.MeshStandardMaterial({
        color: 0x1f2937,
        roughness: 0.56,
        metalness: 0.32,
        side: THREE.DoubleSide,
      });
      const fasciaCyanMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.78,
        toneMapped: false,
      });
      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x0ea5e9,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      });
      const floodMat = new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        toneMapped: false,
      });
      venueDisposables.push(
        seatTex,
        concreteMat,
        darkConcMat,
        seatMat,
        steelMat,
        glassMat,
        canopyMat,
        fasciaCyanMat,
        haloMat,
        floodMat
      );

      // Field-level perimeter concourse retaining wall (r = 88m)
      const pitchWallGeo = new THREE.CylinderGeometry(88.2, 88.2, 2.8, 64, 1, true);
      const pitchWall = new THREE.Mesh(pitchWallGeo, darkConcMat);
      pitchWall.material.side = THREE.DoubleSide;
      pitchWall.position.y = 1.4;

      // Perimeter LED pitch-side sponsor ribbon
      const pitchLedGeo = new THREE.TorusGeometry(88.0, 0.32, 6, 64);
      pitchLedGeo.rotateX(Math.PI / 2);
      const pitchLed = new THREE.Mesh(pitchLedGeo, fasciaCyanMat);
      pitchLed.position.y = 2.65;

      // Lower bowl grandstand (r = 88.5 -> 105.5m, y = 2.8 -> 14.5m)
      const lowerBowlGeo = new THREE.CylinderGeometry(105.5, 88.5, 11.8, 64, 1, true);
      const lowerBowl = new THREE.Mesh(lowerBowlGeo, seatMat);
      lowerBowl.position.y = 8.6;

      // Mezzanine VIP hospitality glass ring (y = 14.5 -> 19.2m)
      const clubGlassGeo = new THREE.CylinderGeometry(106.2, 105.6, 4.7, 64, 1, true);
      const clubGlass = new THREE.Mesh(clubGlassGeo, glassMat);
      clubGlass.position.y = 16.85;

      // Mid-tier 360° Ribbon LED fascia board
      const midLedGeo = new THREE.TorusGeometry(105.4, 0.42, 8, 64);
      midLedGeo.rotateX(Math.PI / 2);
      const midLed = new THREE.Mesh(midLedGeo, fasciaCyanMat);
      midLed.position.y = 14.6;

      // Upper bowl grandstand (r = 106 -> 125m, y = 19.2 -> 36.2m)
      const upperBowlGeo = new THREE.CylinderGeometry(125, 106, 17.0, 64, 1, true);
      const upperBowl = new THREE.Mesh(upperBowlGeo, seatMat);
      upperBowl.position.y = 27.7;

      // Upper rim LED strip
      const upperLedGeo = new THREE.TorusGeometry(124.5, 0.45, 8, 64);
      upperLedGeo.rotateX(Math.PI / 2);
      const upperLed = new THREE.Mesh(upperLedGeo, fasciaCyanMat);
      upperLed.position.y = 36.2;

      // Exterior architectural drum facade wall (visible from high aerial/orbit angles)
      const outerWallGeo = new THREE.CylinderGeometry(126.2, 126.2, 36.5, 64, 1, true);
      const outerWall = new THREE.Mesh(outerWallGeo, concreteMat);
      outerWall.material.side = THREE.DoubleSide;
      outerWall.position.y = 18.25;

      // Cantilevered steel roof canopy ring (r = 85 -> 128m, y = 37..40m)
      const roofRingGeo = new THREE.CylinderGeometry(128.5, 85.0, 3.2, 64, 1, true);
      const roofRing = new THREE.Mesh(roofRingGeo, canopyMat);
      roofRing.position.y = 38.6;

      // Inner compression tension-ring & suspended scoreboard halo
      const innerHaloRingGeo = new THREE.TorusGeometry(85.0, 0.65, 8, 64);
      innerHaloRingGeo.rotateX(Math.PI / 2);
      const innerHaloRing = new THREE.Mesh(innerHaloRingGeo, steelMat);
      innerHaloRing.position.y = 36.8;

      const haloScreenGeo = new THREE.CylinderGeometry(84.4, 84.4, 2.4, 64, 1, true);
      const haloScreen = new THREE.Mesh(haloScreenGeo, haloMat);
      haloScreen.position.y = 35.4;

      venueDisposables.push(
        pitchWallGeo,
        pitchLedGeo,
        lowerBowlGeo,
        clubGlassGeo,
        midLedGeo,
        upperBowlGeo,
        upperLedGeo,
        outerWallGeo,
        roofRingGeo,
        innerHaloRingGeo,
        haloScreenGeo
      );
      venueGroup.add(
        pitchWall,
        pitchLed,
        lowerBowl,
        clubGlass,
        midLed,
        upperBowl,
        upperLed,
        outerWall,
        roofRing,
        innerHaloRing,
        haloScreen
      );

      // 32 exterior structural concrete buttress piers & 24 cantilevered steel roof trusses
      const pierGeo = new THREE.BoxGeometry(2.2, 37.2, 3.8);
      const trussChordGeo = new THREE.BoxGeometry(1.1, 1.3, 44.5);
      const portalGeo = new THREE.BoxGeometry(4.2, 3.4, 1.6);
      venueDisposables.push(pierGeo, trussChordGeo, portalGeo);

      const pierMesh = new THREE.InstancedMesh(pierGeo, concreteMat, 32);
      const trussMesh = new THREE.InstancedMesh(trussChordGeo, steelMat, 24);
      const portalMesh = new THREE.InstancedMesh(portalGeo, darkConcMat, 16);
      const dummy = new THREE.Object3D();

      for (let i = 0; i < 32; i++) {
        const a = (i / 32) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 127.6, 18.6, Math.sin(a) * 127.6);
        dummy.rotation.set(0, -a + Math.PI / 2, 0);
        dummy.updateMatrix();
        pierMesh.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 106.8, 38.8, Math.sin(a) * 106.8);
        dummy.rotation.set(0, -a + Math.PI / 2, 0);
        dummy.rotateX(-0.075);
        dummy.updateMatrix();
        trussMesh.setMatrixAt(i, dummy.matrix);
      }
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        dummy.position.set(Math.cos(a) * 88.6, 1.7, Math.sin(a) * 88.6);
        dummy.rotation.set(0, -a + Math.PI / 2, 0);
        dummy.updateMatrix();
        portalMesh.setMatrixAt(i, dummy.matrix);
      }
      pierMesh.instanceMatrix.needsUpdate = true;
      trussMesh.instanceMatrix.needsUpdate = true;
      portalMesh.instanceMatrix.needsUpdate = true;
      venueGroup.add(pierMesh, trussMesh, portalMesh);

      // 12 towering stadium floodlight stanchions (rising to y = 58m)
      const poleGeo = new THREE.BoxGeometry(1.6, 22, 1.6);
      const headGeo = new THREE.BoxGeometry(9.2, 3.2, 1.1);
      const faceGeo = new THREE.PlaneGeometry(8.6, 2.7);
      venueDisposables.push(poleGeo, headGeo, faceGeo);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + Math.PI / 12;
        const r = 123.5;
        const g = new THREE.Group();
        g.position.set(Math.cos(a) * r, 36.5, Math.sin(a) * r);
        g.lookAt(0, 8, 0);
        const pole = new THREE.Mesh(poleGeo, steelMat);
        pole.position.y = 10.8;
        const headFrame = new THREE.Mesh(headGeo, darkConcMat);
        headFrame.position.set(0, 21.6, 0.7);
        const headFace = new THREE.Mesh(faceGeo, floodMat);
        headFace.position.set(0, 21.6, 1.3);
        g.add(pole, headFrame, headFace);
        venueGroup.add(g);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 2. MOUNTAINS — True Alpine Massif + Pine Foothills (r = 96m .. 345m, 45m .. 168m tall)
    // -------------------------------------------------------------------------
    if (id === 'mountains') {
      const massifMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.9,
        metalness: 0.04,
        flatShading: true,
      });
      const trunkMat = new THREE.MeshStandardMaterial({
        color: 0x4a3525,
        roughness: 0.92,
      });
      const pineMat = new THREE.MeshStandardMaterial({
        color: 0x1b3b2b,
        roughness: 0.86,
        flatShading: true,
      });
      venueDisposables.push(massifMat, trunkMat, pineMat);

      // 3 concentric mountain ranges well outside the 120m x 120m floor
      const ringSpecs = [
        // Foothill dark rocky ridges
        { count: 18, rMin: 128, rVar: 28, hMin: 28, hVar: 22, radMin: 28, radVar: 14, snow: 0.9 },
        // Mid Alpine peaks
        { count: 18, rMin: 182, rVar: 46, hMin: 68, hVar: 48, radMin: 42, radVar: 18, snow: 0.74 },
        // Distant monumental glacier wall
        { count: 16, rMin: 262, rVar: 78, hMin: 112, hVar: 58, radMin: 60, radVar: 24, snow: 0.64 },
      ];

      for (let band = 0; band < ringSpecs.length; band++) {
        const spec = ringSpecs[band];
        for (let i = 0; i < spec.count; i++) {
          const seed = band * 101 + i * 17.3;
          const a = (i / spec.count) * Math.PI * 2 + band * 0.21 + Math.sin(seed) * 0.08;
          const r = spec.rMin + ((i * 29 + band * 13) % spec.rVar);
          const h = spec.hMin + ((i * 37 + band * 19) % spec.hVar);
          const rad = spec.radMin + ((i * 11 + band * 7) % spec.radVar);

          const geo = buildSculptedMassifGeometry(rad, h, 18, 8, seed, spec.snow);
          venueDisposables.push(geo);
          const peak = new THREE.Mesh(geo, massifMat);
          peak.position.set(Math.cos(a) * r, h * 0.49, Math.sin(a) * r);
          peak.rotation.y = seed * 0.4;
          venueGroup.add(peak);
        }
      }

      // 460 Instanced Alpine Evergreen Trees bordering the foothill valley (r = 92..132m)
      const treeCount = 460;
      const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 3.2, 6);
      const canopyGeo = new THREE.ConeGeometry(2.15, 7.6, 7);
      venueDisposables.push(trunkGeo, canopyGeo);
      const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
      const pines = new THREE.InstancedMesh(canopyGeo, pineMat, treeCount);
      const dummy = new THREE.Object3D();

      for (let i = 0; i < treeCount; i++) {
        const hash1 = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
        const hash2 = Math.abs(Math.sin(i * 78.233) * 24634.6345) % 1;
        const a = (i / treeCount) * Math.PI * 2 + (hash1 - 0.5) * 0.14;
        const r = 92 + hash2 * 40;
        const scale = 0.78 + hash1 * 0.78;
        const tx = Math.cos(a) * r;
        const tz = Math.sin(a) * r;

        dummy.position.set(tx, 1.5 * scale, tz);
        dummy.rotation.set(0, hash1 * Math.PI * 2, 0);
        dummy.scale.setScalar(scale);
        dummy.updateMatrix();
        trunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tx, 5.4 * scale, tz);
        dummy.updateMatrix();
        pines.setMatrixAt(i, dummy.matrix);
      }
      trunks.instanceMatrix.needsUpdate = true;
      pines.instanceMatrix.needsUpdate = true;
      venueGroup.add(trunks, pines);
      return;
    }

    // -------------------------------------------------------------------------
    // 3. CITY SKYLINE — Metropolitan Downtown & Supertalls (r = 94m .. 265m, 38m .. 185m tall)
    // -------------------------------------------------------------------------
    if (id === 'city_skyline') {
      const winTex = createCityWindowTexture();
      const podiumMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        roughness: 0.72,
        metalness: 0.25,
      });
      const bldgMat = new THREE.MeshStandardMaterial({
        color: 0x334155,
        map: winTex,
        emissiveMap: winTex,
        emissive: new THREE.Color(0xe2e8f0),
        emissiveIntensity: 0.72,
        roughness: 0.34,
        metalness: 0.52,
      });
      const crownMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.85,
        toneMapped: false,
      });
      const warmCrownMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.8,
        toneMapped: false,
      });
      const beaconMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, toneMapped: false });
      const beaconGeo = new THREE.SphereGeometry(0.6, 8, 8);
      const spireGeo = new THREE.CylinderGeometry(0.18, 0.7, 22, 6);
      venueDisposables.push(
        winTex,
        podiumMat,
        bldgMat,
        crownMat,
        warmCrownMat,
        beaconMat,
        beaconGeo,
        spireGeo
      );

      // Perimeter waterfront avenue ring & boulevard light poles at r = 88m
      const curbGeo = new THREE.RingGeometry(86.5, 92.5, 64);
      curbGeo.rotateX(-Math.PI / 2);
      const curbMat = new THREE.MeshStandardMaterial({
        color: 0x26303d,
        roughness: 0.86,
        metalness: 0.08,
      });
      venueDisposables.push(curbGeo, curbMat);
      const boulevard = new THREE.Mesh(curbGeo, curbMat);
      boulevard.position.y = 0.03;
      venueGroup.add(boulevard);

      const poleGeo = new THREE.CylinderGeometry(0.16, 0.24, 7.5, 6);
      const lampGeo = new THREE.SphereGeometry(0.42, 6, 6);
      venueDisposables.push(poleGeo, lampGeo);
      const poles = new THREE.InstancedMesh(poleGeo, podiumMat, 48);
      const lamps = new THREE.InstancedMesh(lampGeo, warmCrownMat, 48);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * Math.PI * 2;
        const px = Math.cos(a) * 89.2;
        const pz = Math.sin(a) * 89.2;
        dummy.position.set(px, 3.75, pz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        poles.setMatrixAt(i, dummy.matrix);
        dummy.position.set(px, 7.7, pz);
        dummy.updateMatrix();
        lamps.setMatrixAt(i, dummy.matrix);
      }
      poles.instanceMatrix.needsUpdate = true;
      lamps.instanceMatrix.needsUpdate = true;
      venueGroup.add(poles, lamps);

      // 46 multi-part architectural skyscrapers across 3 concentric rings
      const towerCount = 46;
      for (let i = 0; i < towerCount; i++) {
        const ring = i % 3;
        const a = (i / towerCount) * Math.PI * 2 + ring * 0.09;
        const r =
          ring === 0
            ? 104 + ((i * 11) % 24)
            : ring === 1
            ? 146 + ((i * 17) % 38)
            : 202 + ((i * 23) % 52);

        const bw = 13 + ((i * 7) % 12) + ring * 3;
        const bd = 12 + ((i * 5) % 11) + ring * 2;
        const bh =
          ring === 0
            ? 38 + ((i * 19) % 42)
            : ring === 1
            ? 74 + ((i * 29) % 68)
            : 112 + ((i * 31) % 74);

        const podiumH = Math.min(16, bh * 0.18);
        const shaftH = bh - podiumH;
        const tx = Math.cos(a) * r;
        const tz = Math.sin(a) * r;

        const towerGroup = new THREE.Group();
        towerGroup.position.set(tx, 0, tz);
        towerGroup.lookAt(0, 0, 0);

        const podGeo = new THREE.BoxGeometry(bw * 1.18, podiumH, bd * 1.18);
        const shaftGeo = new THREE.BoxGeometry(bw, shaftH, bd);
        // Scale window UVs proportionally to real-world building size (~3.4m per floor)
        const uvAttr = shaftGeo.attributes.uv;
        const repU = Math.max(1, Math.round(bw / 16));
        const repV = Math.max(2, Math.round(shaftH / 34));
        for (let k = 0; k < uvAttr.count; k++) {
          uvAttr.setXY(k, uvAttr.getX(k) * repU, uvAttr.getY(k) * repV);
        }
        uvAttr.needsUpdate = true;

        const podMesh = new THREE.Mesh(podGeo, podiumMat);
        podMesh.position.y = podiumH * 0.5;
        const shaftMesh = new THREE.Mesh(shaftGeo, bldgMat);
        shaftMesh.position.y = podiumH + shaftH * 0.5;

        // Upper architectural setback + slim perimeter cornice lighting under dark roof cap
        const crownH = Math.max(4, bh * 0.08);
        const crownGeo = new THREE.BoxGeometry(bw * 0.72, crownH, bd * 0.72);
        const crownMesh = new THREE.Mesh(crownGeo, podiumMat);
        crownMesh.position.y = bh + crownH * 0.5;

        const parapetGeo = new THREE.BoxGeometry(bw * 1.015, 0.7, bd * 1.015);
        const parapetMesh = new THREE.Mesh(parapetGeo, i % 3 === 0 ? warmCrownMat : crownMat);
        parapetMesh.position.y = bh - 0.38;

        venueDisposables.push(podGeo, shaftGeo, crownGeo, parapetGeo);
        towerGroup.add(podMesh, shaftMesh, crownMesh, parapetMesh);

        // Supertalls get tapered broadcast spires + aviation warning beacons
        if (bh > 110) {
          const spire = new THREE.Mesh(spireGeo, podiumMat);
          spire.position.y = bh + crownH + 11;
          const beacon = new THREE.Mesh(beaconGeo, beaconMat);
          beacon.position.y = bh + crownH + 22.3;
          towerGroup.add(spire, beacon);
        }

        venueGroup.add(towerGroup);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 4. ISLAND SEA — Lagoon Marina Harbor, Volcanic Islands, Palms & Yachts
    // -------------------------------------------------------------------------
    if (id === 'island_sea') {
      const harborWallGeo = new THREE.CylinderGeometry(86.2, 86.2, 1.4, 64, 1, true);
      const boardwalkGeo = new THREE.RingGeometry(85.2, 88.2, 64);
      boardwalkGeo.rotateX(-Math.PI / 2);
      const reefGeo = new THREE.RingGeometry(86.2, 185, 64);
      reefGeo.rotateX(-Math.PI / 2);
      const deepSeaGeo = new THREE.RingGeometry(185, 540, 64);
      deepSeaGeo.rotateX(-Math.PI / 2);

      const seawallMat = new THREE.MeshStandardMaterial({
        color: 0x64748b,
        roughness: 0.84,
        side: THREE.DoubleSide,
      });
      const boardwalkMat = new THREE.MeshStandardMaterial({
        color: 0x6b4c35,
        roughness: 0.85,
      });
      const reefMat = new THREE.MeshStandardMaterial({
        color: 0x0d4f6b,
        roughness: 0.14,
        metalness: 0.48,
      });
      const deepSeaMat = new THREE.MeshStandardMaterial({
        color: 0x06253c,
        roughness: 0.12,
        metalness: 0.58,
      });
      const sandMat = new THREE.MeshStandardMaterial({
        color: 0xc2a57a,
        roughness: 0.92,
        flatShading: true,
      });
      const islandMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.88,
        metalness: 0.04,
        flatShading: true,
      });
      const yachtHullMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.25,
        metalness: 0.35,
      });
      const yachtGlassMat = new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        roughness: 0.15,
        metalness: 0.78,
      });
      const dockGlowMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        toneMapped: false,
      });
      const yachtGlowMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.75,
        toneMapped: false,
      });
      const palmTrunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f35, roughness: 0.9 });
      const palmLeafMat = new THREE.MeshStandardMaterial({
        color: 0x166534,
        roughness: 0.82,
        side: THREE.DoubleSide,
      });

      venueDisposables.push(
        harborWallGeo,
        boardwalkGeo,
        reefGeo,
        deepSeaGeo,
        seawallMat,
        boardwalkMat,
        reefMat,
        deepSeaMat,
        sandMat,
        islandMat,
        yachtHullMat,
        yachtGlassMat,
        dockGlowMat,
        yachtGlowMat,
        palmTrunkMat,
        palmLeafMat
      );

      const harborWall = new THREE.Mesh(harborWallGeo, seawallMat);
      harborWall.position.y = 0.22;
      const boardwalk = new THREE.Mesh(boardwalkGeo, boardwalkMat);
      boardwalk.position.y = 0.32;
      const reef = new THREE.Mesh(reefGeo, reefMat);
      reef.position.y = 0.05;
      const deepSea = new THREE.Mesh(deepSeaGeo, deepSeaMat);
      deepSea.position.y = 0.035;
      venueGroup.add(harborWall, boardwalk, reef, deepSea);

      // 36 harbor pier bollards around the marina promenade
      const bollardGeo = new THREE.CylinderGeometry(0.22, 0.28, 1.35, 8);
      const bollardTopGeo = new THREE.SphereGeometry(0.24, 6, 6);
      venueDisposables.push(bollardGeo, bollardTopGeo);
      const bollards = new THREE.InstancedMesh(bollardGeo, seawallMat, 36);
      const bollardLamps = new THREE.InstancedMesh(bollardTopGeo, dockGlowMat, 36);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const bx = Math.cos(a) * 86.7;
        const bz = Math.sin(a) * 86.7;
        dummy.position.set(bx, 0.88, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        bollards.setMatrixAt(i, dummy.matrix);
        dummy.position.set(bx, 1.62, bz);
        dummy.updateMatrix();
        bollardLamps.setMatrixAt(i, dummy.matrix);
      }
      bollards.instanceMatrix.needsUpdate = true;
      bollardLamps.instanceMatrix.needsUpdate = true;
      venueGroup.add(bollards, bollardLamps);

      // 8 large sculpted volcanic islands with crescent beaches & palm groves
      const palmPositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.22;
        const r = 138 + (i % 3) * 48;
        const rad = 28 + (i % 4) * 11;
        const h = 24 + ((i * 19) % 52);

        const beachGeo = new THREE.CylinderGeometry(rad * 0.88, rad * 1.12, 2.8, 18);
        const peakGeo = buildSculptedMassifGeometry(
          rad * 0.82,
          h,
          14,
          6,
          i * 31.7,
          0.95, // Tropical green & volcanic rock without snow cap
          0x1e4d2b,
          0x334155,
          0x475569
        );
        venueDisposables.push(beachGeo, peakGeo);

        const ix = Math.cos(a) * r;
        const iz = Math.sin(a) * r;
        const beach = new THREE.Mesh(beachGeo, sandMat);
        beach.position.set(ix, 0.9, iz);
        beach.scale.set(1.18, 1, 0.86);
        beach.rotation.y = a + 0.6;

        const peak = new THREE.Mesh(peakGeo, islandMat);
        peak.position.set(ix, h * 0.46 + 1.2, iz);
        peak.rotation.y = i * 0.85;
        venueGroup.add(beach, peak);

        // Scatter 14 palms along each island's beach perimeter
        for (let p = 0; p < 14; p++) {
          const pa = (p / 14) * Math.PI * 2 + i * 0.4;
          const pr = rad * (0.72 + (p % 3) * 0.08);
          palmPositions.push({
            x: ix + Math.cos(pa) * pr,
            y: 2.1,
            z: iz + Math.sin(pa) * pr,
            s: 0.85 + (p % 4) * 0.2,
            rot: pa,
          });
        }
      }

      if (palmPositions.length > 0) {
        const pTrunkGeo = new THREE.CylinderGeometry(0.22, 0.42, 7.2, 6);
        const pCrownGeo = new THREE.ConeGeometry(3.4, 2.4, 7);
        venueDisposables.push(pTrunkGeo, pCrownGeo);
        const pTrunks = new THREE.InstancedMesh(pTrunkGeo, palmTrunkMat, palmPositions.length);
        const pCrowns = new THREE.InstancedMesh(pCrownGeo, palmLeafMat, palmPositions.length);
        for (let i = 0; i < palmPositions.length; i++) {
          const pp = palmPositions[i];
          dummy.position.set(pp.x, pp.y + 3.4 * pp.s, pp.z);
          dummy.rotation.set(0.09, pp.rot, 0.08);
          dummy.scale.setScalar(pp.s);
          dummy.updateMatrix();
          pTrunks.setMatrixAt(i, dummy.matrix);
          dummy.position.set(pp.x + Math.sin(pp.rot) * 0.55, pp.y + 7.1 * pp.s, pp.z + Math.cos(pp.rot) * 0.55);
          dummy.rotation.set(0, pp.rot, 0);
          dummy.updateMatrix();
          pCrowns.setMatrixAt(i, dummy.matrix);
        }
        pTrunks.instanceMatrix.needsUpdate = true;
        pCrowns.instanceMatrix.needsUpdate = true;
        venueGroup.add(pTrunks, pCrowns);
      }

      // 6 Multi-part festival yachts moored in the lagoon (r = 102..132m)
      const hullGeo = new THREE.BoxGeometry(5.6, 2.4, 19.5);
      const cabinGeo = new THREE.BoxGeometry(4.2, 2.2, 9.5);
      const stripGeo = new THREE.BoxGeometry(5.8, 0.35, 17.5);
      const mastGeo = new THREE.CylinderGeometry(0.12, 0.16, 6.5, 6);
      venueDisposables.push(hullGeo, cabinGeo, stripGeo, mastGeo);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + 0.48;
        const yr = 102 + (i % 2) * 18;
        const yg = new THREE.Group();
        yg.position.set(Math.cos(a) * yr, 0.55, Math.sin(a) * yr);
        yg.rotation.y = a + Math.PI * 0.5;
        const hull = new THREE.Mesh(hullGeo, yachtHullMat);
        const cabin = new THREE.Mesh(cabinGeo, yachtGlassMat);
        cabin.position.set(0, 2.0, -1.2);
        const glow = new THREE.Mesh(stripGeo, yachtGlowMat);
        glow.position.set(0, -0.5, 0);
        const mast = new THREE.Mesh(mastGeo, yachtHullMat);
        mast.position.set(0, 5.2, -1.5);
        yg.add(hull, cabin, glow, mast);
        venueGroup.add(yg);
      }
      return;
    }

    // -------------------------------------------------------------------------
    // 5. MEGA TENT — Monumental 128m x 144m x 40m Lattice Steel Festival Megastructure
    //    Spans completely OVER the 120m x 120m buildable arena with zero interior columns!
    // -------------------------------------------------------------------------
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      metalness: 0.72,
      roughness: 0.34,
    });
    const pierConcreteMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.12,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0x151c2c,
      roughness: 0.78,
      metalness: 0.12,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    });
    const ledRibMat = new THREE.MeshBasicMaterial({
      color: 0x22d3ee,
      transparent: true,
      opacity: 0.62,
      toneMapped: false,
    });
    venueDisposables.push(steelMat, pierConcreteMat, canopyMat, ledRibMat);

    const halfSpanX = 64;
    const peakHeightY = 40;
    const aspectY = peakHeightY / halfSpanX;

    // Elliptical dual-chord steel truss arches spanning x = -64m .. +64m
    const outerRibGeo = new THREE.TorusGeometry(halfSpanX, 0.58, 8, 48, Math.PI);
    outerRibGeo.scale(1, aspectY, 1);
    const innerRibGeo = new THREE.TorusGeometry(halfSpanX - 1.8, 0.42, 8, 48, Math.PI);
    innerRibGeo.scale(1, aspectY, 1);
    const ledGeo = new THREE.TorusGeometry(halfSpanX - 2.35, 0.16, 6, 48, Math.PI);
    ledGeo.scale(1, aspectY, 1);
    const pierFootGeo = new THREE.BoxGeometry(3.2, 2.6, 3.2);
    const strutGeo = new THREE.CylinderGeometry(0.14, 0.14, 2.2, 6);
    venueDisposables.push(outerRibGeo, innerRibGeo, ledGeo, pierFootGeo, strutGeo);

    const archZs: number[] = [];
    for (let z = -65; z <= 65; z += 13) archZs.push(z);

    const strutCountPerArch = 20;
    const struts = new THREE.InstancedMesh(strutGeo, steelMat, archZs.length * strutCountPerArch);
    const footings = new THREE.InstancedMesh(pierFootGeo, pierConcreteMat, archZs.length * 2);
    const dummy = new THREE.Object3D();
    let strutIdx = 0;
    let footIdx = 0;

    for (const z of archZs) {
      const outer = new THREE.Mesh(outerRibGeo, steelMat);
      outer.position.set(0, 0, z);
      const inner = new THREE.Mesh(innerRibGeo, steelMat);
      inner.position.set(0, 0, z);
      const led = new THREE.Mesh(ledGeo, ledRibMat);
      led.position.set(0, 0, z);
      venueGroup.add(outer, inner, led);

      // Concrete pier anchors at both feet (x = ±63.1m)
      for (const side of [-1, 1]) {
        dummy.position.set(side * (halfSpanX - 0.9), 1.3, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        footings.setMatrixAt(footIdx++, dummy.matrix);
      }

      // Radial web bracing struts connecting inner and outer truss chords
      for (let s = 0; s < strutCountPerArch; s++) {
        const theta = ((s + 0.5) / strutCountPerArch) * Math.PI;
        const rMid = halfSpanX - 0.9;
        const sx = Math.cos(theta) * rMid;
        const sy = Math.sin(theta) * rMid * aspectY;
        dummy.position.set(sx, sy, z);
        dummy.rotation.set(0, 0, theta - Math.PI / 2);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        struts.setMatrixAt(strutIdx++, dummy.matrix);
      }
    }
    struts.instanceMatrix.needsUpdate = true;
    footings.instanceMatrix.needsUpdate = true;
    venueGroup.add(struts, footings);

    // 7 Longitudinal steel purlin spine trusses running the full 138m length
    const purlinGeo = new THREE.BoxGeometry(0.65, 0.85, 134);
    venueDisposables.push(purlinGeo);
    for (let p = 1; p <= 7; p++) {
      const theta = (p / 8) * Math.PI;
      const px = Math.cos(theta) * (halfSpanX - 0.9);
      const py = Math.sin(theta) * (halfSpanX - 0.9) * aspectY;
      const purlin = new THREE.Mesh(purlinGeo, steelMat);
      purlin.position.set(px, py, 0);
      purlin.rotation.z = theta - Math.PI / 2;
      venueGroup.add(purlin);
    }

    // Architectural vaulted PTFE tensioned canopy roof skin (full symmetric arch over x = -64.65 .. +64.65)
    const roofGeo = new THREE.CylinderGeometry(
      halfSpanX + 0.65,
      halfSpanX + 0.65,
      138,
      44,
      1,
      true,
      Math.PI / 2,
      Math.PI
    );
    roofGeo.rotateX(Math.PI / 2);
    roofGeo.scale(1, aspectY, 1);
    venueDisposables.push(roofGeo);
    const roof = new THREE.Mesh(roofGeo, canopyMat);
    roof.position.set(0, 0, 0);
    venueGroup.add(roof);
  }

  let autoSunsetPhase = 0;
  let lastSkySample: TimeOfDaySkySample | null = null;
  const _goboCol = new THREE.Color();

  return {
    root,
    getActiveSurrounding() {
      return activeSurrounding;
    },
    getSunSkySample() {
      return lastSkySample;
    },
    update(time, delta, cState, audio, primaryColor, secondaryColor) {
      const dt = Math.min(0.05, Math.max(0.001, delta));
      const live = cState.masterPower && !cState.momentaryBlackoutHold;
      const dimmer = Math.max(0.15, cState.masterDimmer);

      // 1. Surrounding venue shell switch
      const targetSurrounding: VenueSurroundingId = cState.venueSurrounding ?? 'none';
      if (targetSurrounding !== activeSurrounding) {
        buildVenueShell(targetSurrounding);
      }

      // 2. Dynamic Day -> Sunset -> Night cycle
      const autoCycle = Boolean(cState.autoSunsetCycle);
      const rawTod = typeof cState.timeOfDay === 'number' ? cState.timeOfDay : 1;
      if (autoCycle || rawTod < 0.985) {
        if (autoCycle) {
          autoSunsetPhase = (autoSunsetPhase + dt * 0.045) % 1;
        }
        const effectiveT = autoCycle
          ? 0.5 - 0.5 * Math.cos(autoSunsetPhase * Math.PI * 2)
          : rawTod;
        const sample = evaluateTimeOfDaySky(effectiveT);
        lastSkySample = sample;
        celestialGroup.visible = true;
        sunDisc.position.set(90 - effectiveT * 180, sample.sunY, sample.sunZ);
        sunHalo.position.copy(sunDisc.position);
        sunHalo.position.z += 2.2;
        sunDiscMat.color.setHex(sample.sunColorHex);
        sunHaloMat.color.setHex(sample.sunColorHex);
        sunHaloMat.opacity = effectiveT > 0.78 ? 0.25 : 0.68;
        sunKeyLight.position.set(sunDisc.position.x * 0.65, Math.max(24, sample.sunY * 0.55), -140);
        sunKeyLight.color.setHex(sample.sunColorHex);
        sunKeyLight.intensity = sample.sunIntensity;
        starMat.opacity = sample.starOpacity;
      } else {
        lastSkySample = null;
        celestialGroup.visible = false;
      }

      // 3. Stadium LED Wristbands
      const wbMode: WristbandModeId = cState.wristbandMode ?? 'off';
      if (wbMode !== 'off' && live) {
        wbMesh.visible = true;
        for (let i = 0; i < WRISTBAND_COUNT; i++) {
          const x = wbBaseX[i];
          const z = wbBaseZ[i];
          const s = evaluateWristbandPattern(wbMode, x, z, time, audio.beatPulse);
          const bob = Math.sin(time * 4.2 + wbPhase[i]) * (0.08 + audio.bass * 0.22);
          wbDummy.position.set(x, wbBaseY[i] + bob, z);
          const sc = 0.55 + s.intensity * (1.25 + audio.beatPulse * 0.55);
          wbDummy.scale.setScalar(sc);
          wbDummy.updateMatrix();
          wbMesh.setMatrixAt(i, wbDummy.matrix);

          wbCol.copy(primaryColor).lerp(secondaryColor, s.colorMix);
          const gain = (0.2 + s.intensity * 1.35) * dimmer;
          wbCol.multiplyScalar(gain);
          wbMesh.setColorAt(i, wbCol);
        }
        wbMesh.instanceMatrix.needsUpdate = true;
        if (wbMesh.instanceColor) wbMesh.instanceColor.needsUpdate = true;
      } else {
        wbMesh.visible = false;
      }

      // 4. Waterfall Pyro Sparks
      const wfOn = Boolean(cState.waterfallPyroActive) && !cState.momentaryBlackoutHold;
      wfPoints.visible = wfOn;
      if (wfOn) {
        const posAttr = wfGeo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < WATERFALL_COUNT; i++) {
          const i3 = i * 3;
          wfPos[i3 + 1] -= wfVelY[i] * dt * (1 + audio.bass * 0.35);
          wfPos[i3] += Math.sin(time * 4 + i) * wfDriftX[i] * dt;
          if (wfPos[i3 + 1] < 0.08) {
            wfPos[i3] = (nextRand() - 0.5) * 16.5;
            wfPos[i3 + 1] = 8.4 + nextRand() * 1.4;
            wfPos[i3 + 2] = -5.6 + (nextRand() - 0.5) * 0.8;
          }
        }
        posAttr.needsUpdate = true;
        wfMat.opacity = 0.72 + audio.high * 0.28;
      }

      // 5. Metallic Streamers Burst
      const seq = cState.streamersSeq ?? 0;
      if (seq > lastStreamersSeq) {
        lastStreamersSeq = seq;
        triggerStreamersBurst();
      }
      if (streamerLife > 0) {
        streamerLife -= dt;
        const fade = Math.max(0, Math.min(1, streamerLife / 1.4));
        stMat.opacity = fade * 0.95;
        for (let i = 0; i < STREAMER_COUNT; i++) {
          stVy[i] -= 5.8 * dt;
          // Air drag for authentic fluttering streamer fall
          stVx[i] *= Math.exp(-dt * 0.85);
          stVz[i] *= Math.exp(-dt * 0.85);
          if (stVy[i] < -2.6) stVy[i] = -2.6;

          stPx[i] += stVx[i] * dt + Math.sin(time * 5 + i) * 0.65 * dt;
          stPy[i] = Math.max(0.08, stPy[i] + stVy[i] * dt);
          stPz[i] += stVz[i] * dt;
          stRot[i] += stSpin[i] * dt;

          stDummy.position.set(stPx[i], stPy[i], stPz[i]);
          stDummy.rotation.set(stRot[i], stRot[i] * 0.7, Math.sin(time * 4 + i) * 0.9);
          stDummy.scale.set(1, 0.85 + Math.sin(time * 8 + i) * 0.25, 1);
          stDummy.updateMatrix();
          stMesh.setMatrixAt(i, stDummy.matrix);
        }
        stMesh.instanceMatrix.needsUpdate = true;
        if (streamerLife <= 0) stMesh.visible = false;
      }

      // 6. Giant Glowing Arena Balloons
      const balloonsOn = Boolean(cState.arenaBalloonsActive);
      balloonGroup.visible = balloonsOn;
      if (balloonsOn) {
        for (let i = 0; i < balloons.length; i++) {
          const b = balloons[i];
          const t = time * b.speed + b.phase;
          const bounce = Math.abs(Math.sin(t * 2.15)) * (2.6 + audio.bass * 1.4);
          b.mesh.position.set(
            b.baseX + Math.sin(t * 0.75) * b.radiusX,
            2.15 + bounce,
            b.baseZ + Math.cos(t * 0.62) * b.radiusZ
          );
          b.mesh.rotation.y = t * 0.5;
          const targetCol = b.useSecondary ? secondaryColor : primaryColor;
          b.mat.color.copy(targetCol);
          b.mat.emissive.copy(targetCol);
          b.mat.emissiveIntensity = live ? 0.45 + dimmer * (0.45 + audio.beatPulse * 0.6) : 0.15;
        }
      }

      // 7. Moving-Head Gobo Floor Projections
      const goboId: GoboPatternId = cState.goboPattern ?? 'none';
      if (goboId !== 'none' && live) {
        if (activeGoboPattern !== goboId) {
          let tex = goboTextures[goboId];
          if (!tex) {
            tex = createGoboTexture(goboId);
            goboTextures[goboId] = tex;
            sharedDisposables.push(tex);
          }
          for (const g of goboEntries) {
            g.mat.map = tex;
            g.mat.needsUpdate = true;
          }
          activeGoboPattern = goboId;
        }
        goboGroup.visible = true;
        const speed = 0.35 + cState.movementSpeed * 1.65;
        for (let i = 0; i < goboEntries.length; i++) {
          const g = goboEntries[i];
          const a = time * speed * 0.55 + g.phase;
          const x = Math.cos(a) * (10.5 + (i % 2) * 3.8);
          const z = 11.5 + Math.sin(a * 1.3) * 7.2;
          g.mesh.position.set(x, 0.04 + i * 0.002, z);
          g.mesh.rotation.y = time * (i % 2 === 0 ? 0.9 : -0.9) * speed;
          const sc = 0.82 + cState.beamZoom * 0.45 + audio.beatPulse * 0.18;
          g.mesh.scale.setScalar(sc);
          _goboCol.copy(i % 2 === 0 ? primaryColor : secondaryColor);
          g.mat.color.copy(_goboCol);
          g.mat.opacity = Math.min(0.72, (0.34 + audio.energy * 0.25 + audio.beatPulse * 0.18) * dimmer);
        }
      } else {
        goboGroup.visible = false;
      }

      return lastSkySample;
    },
    dispose() {
      clearVenueShell();
      scene.remove(root);
      wbMesh.dispose();
      stMesh.dispose();
      for (const d of sharedDisposables) d.dispose();
    },
  };
}
