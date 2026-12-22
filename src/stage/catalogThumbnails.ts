import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  isAnyLedWallType,
  type AudioMetrics,
  type BlockType,
  type ConsoleState,
  type LedWallConfig,
  type StageBlockConfig,
  type TrussConfig,
  type VoxelBlock,
} from '../types/stage';
import {
  computeSolidWorldBox,
  createVoxelBlockInstance,
  getBlockDimensions,
} from './fixtureBuilders';
import { getOrBuildBatchedTemplate } from './mergedTemplates';
import { createGlowSpriteTexture } from './stageTextures';
import {
  getGlobalCadOutlinesVisible,
  setGlobalCadOutlinesVisible,
} from './cadOutlines';
import { acquireSafeWebGLContext, releaseWebGLRenderer } from './webglSafeInit';

const THUMB_W = 168;
const THUMB_H = 120;
const STUDIO_CARD_BG_HEX = 0xf1f5f9;

export interface ThumbnailRequest {
  key: string;
  type: BlockType;
  stageConfig?: StageBlockConfig;
  ledConfig?: LedWallConfig;
  trussConfig?: TrussConfig;
}

const thumbnailCache = new Map<string, string>();
const failedKeys = new Set<string>();
const pendingListeners = new Map<string, Set<(url: string) => void>>();
const queue: ThumbnailRequest[] = [];
const queuedKeys = new Set<string>();
let queueScheduled = false;
let webglDisabled = false;

const isMobileThumb =
  typeof navigator !== 'undefined' &&
  /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

interface OffscreenStudioContext {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  glowTexture: THREE.Texture;
  envRT: THREE.WebGLRenderTarget | null;
}

let studioCtx: OffscreenStudioContext | null = null;
let idleDisposeTimer: ReturnType<typeof setTimeout> | null = null;

function cancelIdleDispose() {
  if (idleDisposeTimer !== null) {
    clearTimeout(idleDisposeTimer);
    idleDisposeTimer = null;
  }
}

function disposeOffscreenStudio() {
  cancelIdleDispose();
  if (!studioCtx) return;
  try {
    studioCtx.envRT?.dispose();
    studioCtx.glowTexture.dispose();
    studioCtx.scene.environment = null;
  } catch {
    // Ignore disposal errors
  }
  releaseWebGLRenderer(studioCtx.renderer);
  studioCtx = null;
}

export function disposeCatalogThumbnailsContext() {
  disposeOffscreenStudio();
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', disposeOffscreenStudio);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) disposeOffscreenStudio();
  });
}

function scheduleIdleDispose() {
  cancelIdleDispose();
  if (!studioCtx || queue.length > 0) return;
  idleDisposeTimer = setTimeout(() => {
    idleDisposeTimer = null;
    if (queue.length === 0) {
      disposeOffscreenStudio();
    }
  }, 1500);
}

const PREVIEW_AUDIO: AudioMetrics = {
  bass: 0.45,
  mid: 0.4,
  high: 0.35,
  energy: 0.48,
  beatPulse: 0.5,
  kickPulse: 0.5,
  snarePulse: 0.25,
  kickLift: 0.2,
  snareDip: 0.1,
  kickHit: false,
  snareHit: false,
  snareSnapStep: 0,
};

const PREVIEW_CONSOLE_IDLE = {
  masterPower: false,
  masterDimmer: 0,
  momentaryBlackoutHold: false,
  activeGroups: {
    allLasers: false,
    ivlCurtains: false,
    skyLasers: false,
    beamBars: false,
    movingHeads: false,
    ledWall: false,
  },
  logoLasText: 'CDBPRO',
  ledColorPalette: 'cyber_cyan',
  ledPattern: 'spectrum',
  ledBrightness: 1.0,
} as unknown as ConsoleState;

const PREVIEW_CONSOLE_LED_ON = {
  ...PREVIEW_CONSOLE_IDLE,
  masterPower: true,
  masterDimmer: 0.88,
  activeGroups: {
    allLasers: false,
    ivlCurtains: false,
    skyLasers: false,
    beamBars: false,
    movingHeads: false,
    ledWall: true,
  },
} as unknown as ConsoleState;

const _primary = new THREE.Color(0x0ea5e9);
const _secondary = new THREE.Color(0x38bdf8);
const _box = new THREE.Box3();
const _center = new THREE.Vector3();
const _size = new THREE.Vector3();
const _dir = new THREE.Vector3(1.12, 0.66, 1.38).normalize();

export function buildThumbnailKey(
  type: BlockType,
  stageConfig?: StageBlockConfig,
  ledConfig?: LedWallConfig,
  trussConfig?: TrussConfig
): string {
  if (type === 'stage_block' && stageConfig) {
    return `${type}:${stageConfig.shape}:${stageConfig.scaleW}:${stageConfig.scaleH}`;
  }
  if (type === 'truss_horizontal' && trussConfig) {
    return `${type}:${trussConfig.spanLength}`;
  }
  if (type === 'truss_gable' && trussConfig) {
    return `${type}:${trussConfig.whiteCanopy ? 1 : 0}`;
  }
  if (type === 'led_wall' && ledConfig) {
    return `${type}:${Math.min(4, ledConfig.width)}:${Math.min(4, ledConfig.height)}`;
  }
  return type;
}

function getOffscreenStudio(): OffscreenStudioContext | null {
  if (webglDisabled || typeof document === 'undefined') return null;
  if (studioCtx) return studioCtx;

  try {
    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = THUMB_W;
    thumbCanvas.height = THUMB_H;
    const acquired = acquireSafeWebGLContext(thumbCanvas, {
      alpha: false,
      antialias: !isMobileThumb,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    if (!acquired) {
      return null;
    }
    const renderer = new THREE.WebGLRenderer({
      canvas: acquired.canvas,
      context: acquired.gl,
      alpha: false,
      antialias: !isMobileThumb,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    renderer.setPixelRatio(1);
    renderer.setSize(THUMB_W, THUMB_H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(STUDIO_CARD_BG_HEX);

    let envRT: THREE.WebGLRenderTarget | null = null;
    if (!isMobileThumb) {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envRT = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 1.15;
        roomEnv.dispose();
        pmrem.dispose();
      } catch {
        // Ignore if PMREM float RT unavailable
      }
    }

    const hemi = new THREE.HemisphereLight(0xffffff, 0x94a3b8, isMobileThumb ? 1.85 : 1.45);
    const key = new THREE.DirectionalLight(0xfffdf8, isMobileThumb ? 2.2 : 2.0);
    key.position.set(7, 11, 9);
    const fill = new THREE.DirectionalLight(0xdbeafe, isMobileThumb ? 1.15 : 0.95);
    fill.position.set(-7, 6, -5);
    const rim = new THREE.DirectionalLight(0xffffff, isMobileThumb ? 0.8 : 0.65);
    rim.position.set(0, 5, -9);
    scene.add(hemi, key, fill, rim);

    const camera = new THREE.PerspectiveCamera(34, THUMB_W / THUMB_H, 0.05, 140);
    const glowTexture = createGlowSpriteTexture();

    studioCtx = { renderer, scene, camera, glowTexture, envRT };
    return studioCtx;
  } catch {
    webglDisabled = true;
    return null;
  }
}

function renderSingleThumbnail(req: ThumbnailRequest): string | null {
  const ctx = getOffscreenStudio();
  if (!ctx) return null;

  const { type, stageConfig, ledConfig, trussConfig } = req;
  const blockData: VoxelBlock = {
    id: `__thumb_${req.key}`,
    type,
    gx: 0,
    gy: 0,
    gz: 0,
    rotY: 0,
    shape: stageConfig?.shape,
    scaleW: stageConfig?.scaleW,
    scaleH: stageConfig?.scaleH,
    ledW: type === 'led_wall' ? Math.min(4, ledConfig?.width ?? 4) : ledConfig?.width,
    ledH: type === 'led_wall' ? Math.min(4, ledConfig?.height ?? 2) : ledConfig?.height,
    trussLen: trussConfig?.spanLength,
    whiteCanopy: trussConfig?.whiteCanopy ?? true,
  };

  let inst: ReturnType<typeof createVoxelBlockInstance> | null = null;
  let batchedPreviewGroup: THREE.Group | null = null;
  let thumbOutlineMat: THREE.LineBasicMaterial | null = null;
  const prevOutlinesVisible = getGlobalCadOutlinesVisible();
  if (!prevOutlinesVisible) setGlobalCadOutlinesVisible(true);
  try {
    inst = createVoxelBlockInstance(blockData, ctx.glowTexture);

    // Batched static blocks (stage decks, trusses, roof canopies, scrims, speakers, barriers)
    // delegate scene rendering to instancedStageBatcher; mount their merged geometry layers here
    // temporarily so their 3D studio thumbnails render identically.
    const batchedTmpl = getOrBuildBatchedTemplate(blockData);
    if (batchedTmpl) {
      batchedPreviewGroup = new THREE.Group();
      for (const layer of batchedTmpl.layers) {
        batchedPreviewGroup.add(new THREE.Mesh(layer.geometry, layer.material));
      }
      if (batchedTmpl.outlineGeometry) {
        thumbOutlineMat = new THREE.LineBasicMaterial({
          color: 0x0b0f17,
          transparent: true,
          opacity: 0.74,
          depthWrite: false,
        });
        const outlineSegs = new THREE.LineSegments(batchedTmpl.outlineGeometry, thumbOutlineMat);
        outlineSegs.userData.isCadOutline = true;
        outlineSegs.userData.excludeFromBounds = true;
        batchedPreviewGroup.add(outlineSegs);
      }
      inst.root.add(batchedPreviewGroup);
    }

    // Strip hitboxes, direction arrows, volumetric beams & additive sprites for clean CAD thumbnail
    inst.root.traverse((obj) => {
      if ((obj.userData?.excludeFromBounds || obj.userData?.isCollider) && !obj.userData?.isCadOutline) {
        obj.visible = false;
      }
      if (obj instanceof THREE.Sprite) {
        obj.visible = false;
      }
    });

    // Showcase live screen/UI graphics cleanly on LED screens & DJ gear
    if (isAnyLedWallType(type) || type === 'dj_deck') {
      inst.update(1.4, 0.016, PREVIEW_CONSOLE_LED_ON, PREVIEW_AUDIO, _primary, _secondary, 0, 1, null, false);
    } else {
      inst.update(0, 0.016, PREVIEW_CONSOLE_IDLE, PREVIEW_AUDIO, _primary, _secondary, 0, 1, null, false);
    }

    ctx.scene.add(inst.root);
    inst.root.updateMatrixWorld(true);
    computeSolidWorldBox(inst.root, _box);

    if (_box.isEmpty()) {
      const fallbackDims = getBlockDimensions(type, stageConfig, ledConfig, trussConfig);
      _box.min.set(-fallbackDims.w / 2, 0, -fallbackDims.d / 2);
      _box.max.set(fallbackDims.w / 2, fallbackDims.h, fallbackDims.d / 2);
    }

    _box.getCenter(_center);
    _box.getSize(_size);

    const maxHalf = Math.max(_size.x, _size.y, _size.z, 0.35) * 0.5;
    const radius = Math.max(0.32, Math.hypot(_size.x, _size.y, _size.z) * 0.5);
    const fovRad = THREE.MathUtils.degToRad(ctx.camera.fov);
    const fitDist = Math.max(maxHalf * 2.25, (radius / Math.sin(fovRad * 0.5)) * 1.06);

    ctx.camera.position.copy(_center).addScaledVector(_dir, fitDist);
    ctx.camera.lookAt(_center);
    ctx.camera.updateProjectionMatrix();

    ctx.renderer.render(ctx.scene, ctx.camera);
    const dataUrl = ctx.renderer.domElement.toDataURL('image/png');
    return dataUrl;
  } catch {
    return null;
  } finally {
    if (!prevOutlinesVisible) setGlobalCadOutlinesVisible(false);
    if (thumbOutlineMat) thumbOutlineMat.dispose();
    if (inst) {
      if (batchedPreviewGroup) {
        inst.root.remove(batchedPreviewGroup);
      }
      ctx.scene.remove(inst.root);
      inst.dispose();
    }
  }
}

function scheduleQueueDrain() {
  if (queueScheduled || queue.length === 0) return;
  queueScheduled = true;

  const drainBatch = () => {
    queueScheduled = false;
    if (queue.length === 0) {
      scheduleIdleDispose();
      return;
    }
    cancelIdleDispose();

    const batchSize = isMobileThumb ? 2 : 4;
    for (let i = 0; i < batchSize && queue.length > 0; i++) {
      const req = queue.shift()!;
      queuedKeys.delete(req.key);
      if (thumbnailCache.has(req.key) || failedKeys.has(req.key)) continue;

      const url = renderSingleThumbnail(req);
      if (url) {
        thumbnailCache.set(req.key, url);
        const listeners = pendingListeners.get(req.key);
        if (listeners) {
          for (const cb of listeners) cb(url);
          pendingListeners.delete(req.key);
        }
      } else {
        failedKeys.add(req.key);
        pendingListeners.delete(req.key);
      }
    }

    if (queue.length > 0) {
      scheduleQueueDrain();
    } else {
      scheduleIdleDispose();
    }
  };

  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(drainBatch);
  } else {
    setTimeout(drainBatch, 16);
  }
}

export function requestCatalogThumbnail(
  req: ThumbnailRequest,
  onReady: (url: string) => void
): () => void {
  const existing = thumbnailCache.get(req.key);
  if (existing) {
    onReady(existing);
    return () => {};
  }
  if (webglDisabled || failedKeys.has(req.key)) {
    return () => {};
  }

  let set = pendingListeners.get(req.key);
  if (!set) {
    set = new Set();
    pendingListeners.set(req.key, set);
  }
  set.add(onReady);

  const idxInQueue = queue.findIndex((item) => item.key === req.key);
  if (idxInQueue > 0) {
    const [existingReq] = queue.splice(idxInQueue, 1);
    queue.unshift(existingReq);
  } else if (!queuedKeys.has(req.key)) {
    queuedKeys.add(req.key);
    queue.unshift(req);
  }
  scheduleQueueDrain();

  return () => {
    const s = pendingListeners.get(req.key);
    if (s) {
      s.delete(onReady);
      if (s.size === 0) pendingListeners.delete(req.key);
    }
  };
}

export function getCachedCatalogThumbnail(key: string): string | null {
  return thumbnailCache.get(key) ?? null;
}

export function useCatalogThumbnail(
  type: BlockType,
  stageConfig?: StageBlockConfig,
  ledConfig?: LedWallConfig,
  trussConfig?: TrussConfig
): string | null {
  const key = buildThumbnailKey(type, stageConfig, ledConfig, trussConfig);
  const [url, setUrl] = useState<string | null>(() => thumbnailCache.get(key) ?? null);

  useEffect(() => {
    const cached = thumbnailCache.get(key);
    if (cached) {
      setUrl(cached);
      return;
    }
    setUrl(null);
    return requestCatalogThumbnail(
      { key, type, stageConfig, ledConfig, trussConfig },
      (nextUrl) => setUrl(nextUrl)
    );
  }, [key, type, stageConfig, ledConfig, trussConfig]);

  return url;
}
