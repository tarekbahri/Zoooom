import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  GRAPHICS_QUALITY_PRESETS,
  classifyBlockLayer,
  type GraphicsQualityTier,
  type LayerFlags,
} from '../utils/builderProTools';
import { getCustomLogoAsset } from './customAssets';
import {
  CAMERA_PRESETS,
  COLOR_PALETTES,
  GRID_HALF_EXTENT,
  LASER_COLOR_BANKS,
  LED_COLOR_BANKS,
  LIGHT_COLOR_BANKS,
  MAX_BUILD_HEIGHT,
  getArenaSkyMood,
  getPitchFlipAngles,
  isAnyLedWallType,
  isBonusProModel,
  isControlSystemType,
  isExpandedLightingFxType,
  isExpandedStageDeckType,
  isFireworkMortarType,
  isHybridStrobeType,
  isKineticSystemType,
  isPixelBarType,
  isProLaserType,
  isRiggingHardwareType,
  isStageScenicType,
  isTrussType,
  type AppMode,
  type ArenaFloorId,
  type ArenaSkyMoodId,
  type AudioMetrics,
  type BlockType,
  type CameraPresetId,
  type ConsoleState,
  type LedWallConfig,
  type PitchFlipMode,
  type StageBlockConfig,
  type TrussConfig,
  type VoxelBlock,
} from '../types/stage';
import { buildStageEnvironment } from './stageEnvironment';
import { resolveSceneLightingConfig } from './studioEnvironment';
import { solveMagneticSnap } from './magneticSnap';
import { createGlowSpriteTexture } from './stageTextures';
import {
  computeSolidWorldBox,
  createForwardDirectionArrow,
  createGhostPreviewGroup,
  createVoxelBlockInstance,
  remapLedWallGroupUvs,
  type VoxelBlockInstance,
} from './fixtureBuilders';
import {
  evaluateCinemaPathPose,
  type CinemaPoseResult,
  type StageCameraAnchors,
} from './cinemaPath';
import { createInstancedStageBatcher } from './instancedStageBatcher';
import { setGlobalCadOutlinesVisible } from './cadOutlines';
import { createArenaFxSystems, type MortarAnchor } from './arenaFxSystems';
import {
  beginLaserOcclusionFrame,
  buildSolidColliderObb,
  createLaserBounceBeamPool,
  createLaserHitSpotPool,
  endLaserOcclusionFrame,
  isLaserOccludingBlockType,
  type SolidColliderObb,
} from './laserOcclusion';
import {
  computeSpatialAudioParams,
  createProAtmosphereFx,
  evaluateKineticWaveOffset,
  selectNextAutoCamPreset,
} from './proAtmosphereFx';
import { updateSharedHardwareLeds } from './sharedMaterials';
import type { AudioEngine } from '../audio/AudioEngine';
import type { LedMediaManager } from './LedMediaManager';
import { isExpandedMoverFixture } from './lightingFxExpansion';
import {
  HAZE_SCATTER_FACTOR,
  evaluateDoubleTap,
  isRfxConfigurableType,
  type DoubleTapTrackerState,
} from './fxSetupHelpers';
import {
  createAdaptiveQualityState,
  detectDevicePerformanceProfile,
  shouldKeepLoopAwake,
  shouldSkipFrameForTargetFps,
  stepAdaptiveQualityState,
} from './renderScheduler';
import { useI18n } from '../i18n/I18nContext';
import {
  acquireSafeWebGLContext,
  isNullWebglContextError,
  releaseWebGLRenderer,
} from './webglSafeInit';
import { disposeCatalogThumbnailsContext } from './catalogThumbnails';
import type { AppLanguage } from '../i18n/translations';

const WEBGL_RECOVERY_COPY: Record<
  AppLanguage,
  {
    unavailableTitle: string;
    lostTitle: string;
    lostDesc: string;
    rebuildBtn: string;
    reloadBtn: string;
  }
> = {
  en: {
    unavailableTitle: '3D Viewport Unavailable',
    lostTitle: '3D Graphics Context Paused',
    lostDesc:
      'Your device temporarily released 3D graphics memory (background switch or heavy GPU load). Your stage blocks are safe.',
    rebuildBtn: 'Restore 3D Stage',
    reloadBtn: 'Reload App',
  },
  fr: {
    unavailableTitle: 'Vue 3D indisponible',
    lostTitle: 'Contexte graphique 3D mis en pause',
    lostDesc:
      'Votre appareil a libéré la mémoire graphique (changement d’application ou charge GPU). Votre scène est intacte.',
    rebuildBtn: 'Restaurer la scène 3D',
    reloadBtn: 'Recharger',
  },
  de: {
    unavailableTitle: '3D-Ansicht nicht verfügbar',
    lostTitle: '3D-Grafikkontext pausiert',
    lostDesc:
      'Das Gerät hat den Grafikspeicher vorübergehend freigegeben. Ihre Bühnenblöcke sind gespeichert.',
    rebuildBtn: '3D-Bühne wiederherstellen',
    reloadBtn: 'App neu laden',
  },
  ar: {
    unavailableTitle: 'محرّك العرض 3D غير متاح',
    lostTitle: 'تم إيقاف محرّك 3D مؤقتاً',
    lostDesc:
      'قام الجهاز بتحرير ذاكرة الرسوميات مؤقتاً (بسبب الخلفية أو ضغط المعالج). تصميم المسرح ما زال محفوظاً.',
    rebuildBtn: 'استعادة المسرح 3D',
    reloadBtn: 'تحديث التطبيق',
  },
};

interface StageCanvasProps {
  mode: AppMode;
  blocks: VoxelBlock[];
  selectedBlockType: BlockType;
  stageConfig: StageBlockConfig;
  ledConfig: LedWallConfig;
  trussConfig: TrussConfig;
  workLightEnabled: boolean;
  smartSnapEnabled: boolean;
  buildRotX?: number;
  buildRotY: number;
  buildRotZ?: number;
  buildPitchFlip: PitchFlipMode;
  eraserMode: boolean;
  selectMode: boolean;
  selectedBlockIds: string[];
  selectedFxBlockId?: string | null;
  consoleState: ConsoleState;
  liveConsoleRef?: React.MutableRefObject<ConsoleState>;
  cameraPresetRequest: { id: CameraPresetId; seq: number } | null;
  audioEngine: AudioEngine;
  ledMediaManager: LedMediaManager;
  onPlaceBlock: (
    gx: number,
    gy: number,
    gz: number,
    rotX: number,
    rotY: number,
    rotZ: number
  ) => void;
  onDeleteBlock: (id: string) => void;
  onToggleSelectBlock: (id: string) => void;
  onSelectFxBlock?: (id: string | null) => void;
  onCanvasDoubleTap?: () => void;
  onAudioMetricsFrame: (metrics: AudioMetrics) => void;
  onAutoDjDrop?: () => void;
  onAutoDjBpmChange?: (bpm: number) => void;
  compactPreview?: boolean;
  paused?: boolean;
  displayPureMode?: boolean;
  displayAllowBuilderScene?: boolean;
  remoteAudioRef?: React.MutableRefObject<{ metrics: AudioMetrics; receivedAt: number } | null>;
  remoteBeatTriggerRef?: React.MutableRefObject<{ kickSeq: number; snareSeq: number }>;
  // Pro Suite additions
  layerVisibility?: LayerFlags;
  layerLocks?: LayerFlags;
  gizmoEnabled?: boolean;
  gizmoMode?: 'translate' | 'rotate';
  onMoveBlock?: (id: string, gx: number, gy: number, gz: number) => void;
  onRotateBlock?: (id: string, rotX: number, rotY: number, rotZ: number) => void;
  graphicsQuality?: GraphicsQualityTier;
  customLogoVersion?: number;
  canvasHandleRef?: React.MutableRefObject<StageCanvasHandle | null>;
  anchorBlockId?: string | null;
  anchorContainerRef?: React.RefObject<HTMLDivElement | null>;
  rfxEditingActive?: boolean;
  onSelectAnchorBlock?: (id: string | null) => void;
}

export interface RemoteCursorHoverInfo {
  hitBlockId: string | null;
  coords: [number, number, number] | null;
  snapLocked: boolean;
}

export interface StageCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  captureSnapshot: (scale?: 1 | 2) => Promise<string | null>;
  setRemoteCursor: (nx: number, ny: number, visible: boolean) => RemoteCursorHoverInfo | null;
  triggerRemoteClick: (nx: number, ny: number, button: 'left' | 'right') => void;
  applyRemoteCameraDelta: (
    dAzimuth: number,
    dPolar: number,
    dZoom: number,
    dPanX: number,
    dPanY: number
  ) => void;
}

const _camTargetPos = new THREE.Vector3();
const _camTargetLook = new THREE.Vector3();
const _anchorWorldPos = new THREE.Vector3();
const _anchorNdcPos = new THREE.Vector3();
const _laserPrimary = new THREE.Color();
const _laserSecondary = new THREE.Color();
const _lightPrimary = new THREE.Color();
const _lightSecondary = new THREE.Color();
const _ledPrimary = new THREE.Color();
const _ledSecondary = new THREE.Color();
const _djNeutralPrimary = new THREE.Color(0x38bdf8);
const _djNeutralSecondary = new THREE.Color(0xe2e8f0);
const _smokeNeutralColor = new THREE.Color(0xe2e8f0);
const _hazeScatterColor = new THREE.Color(0xe2e8f0);
const _bounceColor = new THREE.Color();
const _crowdPrimary = new THREE.Color();
const _crowdSecondary = new THREE.Color();
const _pointer = new THREE.Vector2();
const _normal = new THREE.Vector3();
const _existingBox = new THREE.Box3();
const _unrotatedPreviewBox = new THREE.Box3();
const _newRotPos = new THREE.Vector3();
const _newRotNorm = new THREE.Vector3();
const _cursorPt = new THREE.Vector3();
const _yAxis = new THREE.Vector3(0, 1, 0);
const _rotEuler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rotMat = new THREE.Matrix4();
const _invRotMat = new THREE.Matrix4();
const _localNorm = new THREE.Vector3();
const _surfQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _ghostTargetPos = new THREE.Vector3();
const _ghostTargetQuat = new THREE.Quaternion();
const _rotatedPreviewBox = new THREE.Box3();
const _remoteCamOffset = new THREE.Vector3();
const _remoteCamSpherical = new THREE.Spherical();
const _remoteCamRight = new THREE.Vector3();
const _remoteCamUp = new THREE.Vector3();
const _cinemaPoseOut: CinemaPoseResult = {
  pos: [0, 0, 0],
  look: [0, 0, 0],
  followLambda: 3.0,
  activeStepIndex: 0,
};
const _cinemaAnchorsTmp: StageCameraAnchors = {
  stageCenter: [0, 2.2, -3],
  djFocus: [0, 2.4, -2.5],
};

function isRigFixtureType(type: BlockType): boolean {
  return (
    isProLaserType(type) ||
    isPixelBarType(type) ||
    isHybridStrobeType(type) ||
    isKineticSystemType(type) ||
    isControlSystemType(type) ||
    isExpandedLightingFxType(type) ||
    isAnyLedWallType(type) ||
    type === 'rig_spreader_beam' ||
    type === 'rig_bridle_apex' ||
    type === 'rig_pa_bumper' ||
    type === 'rig_chain_bag' ||
    type === 'rig_clamp_t_bar' ||
    type === 'beam_mover' ||
    type === 'wash_mover' ||
    type === 'gyro_orb_mover' ||
    type === 'blinder' ||
    type === 'cryo_jet' ||
    type === 'aurora_cryo_gantry' ||
    type === 'spark_fountain' ||
    type === 'plasma_spark_wheel' ||
    type === 'flame_jet' ||
    type === 'flame_cannon' ||
    type === 'haze_machine' ||
    type === 'co2_cryo_bazooka' ||
    type === 'bubble_snow_machine' ||
    type === 'line_array' ||
    type === 'chain_hoist'
  );
}

function isSideClampMover(type: BlockType): boolean {
  return (
    type === 'beam_mover' ||
    type === 'wash_mover' ||
    type === 'gyro_orb_mover' ||
    (isExpandedLightingFxType(type) && isExpandedMoverFixture(type))
  );
}

function isUnderHangFlippable(type: BlockType): boolean {
  return (
    isProLaserType(type) ||
    isPixelBarType(type) ||
    isHybridStrobeType(type) ||
    (isExpandedLightingFxType(type) &&
      type !== 'confetti_stadium_blower' &&
      type !== 'low_fog_chiller') ||
    type === 'kinetic_winch' ||
    type === 'kinetic_truss_tri' ||
    type === 'beam_mover' ||
    type === 'wash_mover' ||
    type === 'gyro_orb_mover' ||
    type === 'blinder' ||
    type === 'cryo_jet' ||
    type === 'co2_cryo_bazooka' ||
    type === 'bubble_snow_machine' ||
    type === 'aurora_cryo_gantry' ||
    type === 'spark_fountain' ||
    type === 'plasma_spark_wheel' ||
    type === 'flame_jet' ||
    type === 'flame_cannon' ||
    type === 'haze_machine'
  );
}

function computeRotatedPreviewBox(
  unrotBox: THREE.Box3,
  rotX: number,
  rotY: number,
  rotZ: number,
  outBox: THREE.Box3
) {
  _rotEuler.set(rotX, rotY, rotZ, 'YXZ');
  _rotMat.makeRotationFromEuler(_rotEuler);
  outBox.copy(unrotBox).applyMatrix4(_rotMat);
}

function resolveSurfaceRotation(
  type: BlockType,
  rx: number,
  ry: number,
  rz: number,
  hitBlockType: BlockType,
  userRotX: number,
  userRotY: number,
  userRotZ: number,
  userPitchFlip: PitchFlipMode,
  worldNormal?: THREE.Vector3 | null
): [number, number, number] {
  const hasCustomTilt = Math.abs(userRotX) > 0.015 || Math.abs(userRotZ) > 0.015;

  // Smooth inclined face alignment when attaching onto tilted trusses or angled surfaces
  if (worldNormal) {
    const maxAxis = Math.max(Math.abs(worldNormal.x), Math.abs(worldNormal.y), Math.abs(worldNormal.z));
    if (maxAxis < 0.985 && !hasCustomTilt && (isRigFixtureType(type) || isTrussType(type))) {
      _surfQuat.setFromUnitVectors(_yAxis, worldNormal);
      _yawQuat.setFromAxisAngle(worldNormal, userRotY);
      _surfQuat.premultiply(_yawQuat);
      _rotEuler.setFromQuaternion(_surfQuat, 'YXZ');
      return [_rotEuler.x, _rotEuler.y, _rotEuler.z];
    }
  }

  if (ry > 0 || (rx === 0 && ry === 0 && rz === 0)) {
    return [userRotX, userRotY, userRotZ];
  }

  if (ry < 0) {
    if (isUnderHangFlippable(type)) {
      const rotZ =
        hasCustomTilt && userPitchFlip === 'flip_180'
          ? 0
          : Math.abs(userRotZ) > 0.015
          ? userRotZ
          : Math.PI;
      return [userRotX, userRotY, rotZ];
    }
    return [userRotX, userRotY, userRotZ];
  }

  if (isSideClampMover(type) && isTrussType(hitBlockType) && !hasCustomTilt) {
    if (rx > 0) return [0, userRotY, -Math.PI / 2];
    if (rx < 0) return [0, userRotY, Math.PI / 2];
    if (rz > 0) return [Math.PI / 2, userRotY, 0];
    return [-Math.PI / 2, userRotY, 0];
  }

  if (isRigFixtureType(type)) {
    let faceYaw = 0;
    if (rx > 0) faceYaw = Math.PI / 2;
    else if (rx < 0) faceYaw = -Math.PI / 2;
    else if (rz > 0) faceYaw = 0;
    else if (rz < 0) faceYaw = Math.PI;
    const totalYaw = (faceYaw + userRotY) % (Math.PI * 2);
    return [userRotX, totalYaw, userRotZ];
  }

  return [userRotX, userRotY, userRotZ];
}

type HighlightKind =
  | 'none'
  | 'eraser'
  | 'select_hover'
  | 'selected'
  | 'fx_hover'
  | 'fx_selected';

function applyInstanceHighlight(inst: VoxelBlockInstance, kind: HighlightKind) {
  const wireMat = inst.highlightWire.material as THREE.LineBasicMaterial;
  const hitMat = inst.hitBox.material as THREE.MeshBasicMaterial;

  if (kind === 'eraser') {
    wireMat.color.setHex(0xf43f5e);
    wireMat.opacity = 0.95;
    inst.highlightWire.visible = true;
    hitMat.visible = false;
  } else if (kind === 'selected') {
    wireMat.color.setHex(0x22d3ee);
    wireMat.opacity = 0.95;
    inst.highlightWire.visible = true;
    hitMat.color.setHex(0x06b6d4);
    hitMat.transparent = true;
    hitMat.opacity = 0.16;
    hitMat.depthWrite = false;
    hitMat.visible = true;
  } else if (kind === 'select_hover') {
    wireMat.color.setHex(0x67e8f9);
    wireMat.opacity = 0.95;
    inst.highlightWire.visible = true;
    hitMat.color.setHex(0x22d3ee);
    hitMat.transparent = true;
    hitMat.opacity = 0.08;
    hitMat.depthWrite = false;
    hitMat.visible = true;
  } else if (kind === 'fx_selected') {
    wireMat.color.setHex(0xa78bfa);
    wireMat.opacity = 0.95;
    inst.highlightWire.visible = true;
    hitMat.color.setHex(0x8b5cf6);
    hitMat.transparent = true;
    hitMat.opacity = 0.18;
    hitMat.depthWrite = false;
    hitMat.visible = true;
  } else if (kind === 'fx_hover') {
    wireMat.color.setHex(0xc4b5fd);
    wireMat.opacity = 0.95;
    inst.highlightWire.visible = true;
    hitMat.color.setHex(0xa78bfa);
    hitMat.transparent = true;
    hitMat.opacity = 0.09;
    hitMat.depthWrite = false;
    hitMat.visible = true;
  } else {
    wireMat.opacity = 0.95;
    inst.highlightWire.visible = false;
    hitMat.visible = false;
  }

  // Show bright 3D glowing cyan/orange forward-facing direction arrow on selected & hovered items in Builder
  let dirArrow = inst.root.userData.__dirArrow as THREE.Group | undefined;
  if (kind === 'selected' || kind === 'select_hover') {
    if (!dirArrow) {
      dirArrow = createForwardDirectionArrow();
      inst.root.userData.__dirArrow = dirArrow;
      inst.root.add(dirArrow);
    }
    const localSolid = inst.root.userData?.localSolidBox as THREE.Box3 | undefined;
    const frontZ =
      localSolid instanceof THREE.Box3 && !localSolid.isEmpty()
        ? localSolid.max.z
        : inst.boxD * 0.5;
    const centerY = inst.hitBox ? inst.hitBox.position.y : inst.boxH * 0.5;
    dirArrow.position.set(0, centerY, frontZ);
    dirArrow.visible = true;
  } else if (dirArrow) {
    dirArrow.visible = false;
  }
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  mode,
  blocks,
  selectedBlockType,
  stageConfig,
  ledConfig,
  trussConfig,
  workLightEnabled,
  smartSnapEnabled,
  buildRotX,
  buildRotY,
  buildRotZ,
  buildPitchFlip,
  eraserMode,
  selectMode,
  selectedBlockIds,
  selectedFxBlockId = null,
  consoleState,
  liveConsoleRef,
  cameraPresetRequest,
  audioEngine,
  ledMediaManager,
  onPlaceBlock,
  onDeleteBlock,
  onToggleSelectBlock,
  onSelectFxBlock,
  onCanvasDoubleTap,
  onAudioMetricsFrame,
  onAutoDjDrop,
  onAutoDjBpmChange,
  compactPreview = false,
  paused = false,
  displayPureMode = false,
  displayAllowBuilderScene = false,
  remoteAudioRef,
  remoteBeatTriggerRef,
  layerVisibility,
  layerLocks,
  gizmoEnabled = false,
  gizmoMode = 'translate',
  onMoveBlock,
  onRotateBlock,
  graphicsQuality = 'medium',
  customLogoVersion = 0,
  canvasHandleRef,
  anchorBlockId = null,
  anchorContainerRef,
  rfxEditingActive = false,
  onSelectAnchorBlock,
}) => {
  const { language } = useI18n();
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [webglContextLost, setWebglContextLost] = useState<boolean>(false);
  const [canvasMountEpoch, setCanvasMountEpoch] = useState<number>(0);
  const webglAutoRetryRef = useRef<number>(0);

  const pitchDefaults = getPitchFlipAngles(buildPitchFlip);
  const effBuildRotX = buildRotX ?? pitchDefaults.rotX;
  const effBuildRotZ = buildRotZ ?? pitchDefaults.rotZ;

  const modeRef = useRef(mode);
  const blocksRef = useRef(blocks);
  const selectedTypeRef = useRef(selectedBlockType);
  const stageCfgRef = useRef(stageConfig);
  const ledCfgRef = useRef(ledConfig);
  const trussCfgRef = useRef(trussConfig);
  const workLightRef = useRef(workLightEnabled);
  const smartSnapRef = useRef(smartSnapEnabled);
  const buildRotXRef = useRef(effBuildRotX);
  const buildRotYRef = useRef(buildRotY);
  const buildRotZRef = useRef(effBuildRotZ);
  const buildPitchFlipRef = useRef(buildPitchFlip);
  const eraserModeRef = useRef(eraserMode);
  const selectModeRef = useRef(selectMode);
  const selectedIdSetRef = useRef<Set<string>>(new Set(selectedBlockIds));
  const selectedBlockIdsRef = useRef<string[]>(selectedBlockIds);
  const selectedFxIdRef = useRef<string | null>(selectedFxBlockId);
  const pausedRef = useRef(paused);
  const displayPureRef = useRef(displayPureMode);
  const displayAllowBuilderRef = useRef(displayAllowBuilderScene);
  const compactPreviewRef = useRef(compactPreview);
  const remoteAudioPropRef = useRef(remoteAudioRef);
  const remoteBeatPropRef = useRef(remoteBeatTriggerRef);
  const layerVisRef = useRef<LayerFlags | undefined>(layerVisibility);
  const layerLocksRef = useRef<LayerFlags | undefined>(layerLocks);
  const gizmoEnabledRef = useRef<boolean>(gizmoEnabled);
  const gizmoModeRef = useRef<'translate' | 'rotate'>(gizmoMode);
  const gfxQualityRef = useRef<GraphicsQualityTier>(graphicsQuality);
  const customLogoVersionRef = useRef<number>(customLogoVersion);
  const canvasHandlePropRef = useRef(canvasHandleRef);
  const anchorBlockIdRef = useRef<string | null>(anchorBlockId);
  const anchorContainerPropRef = useRef(anchorContainerRef);
  const rfxEditingActiveRef = useRef<boolean>(Boolean(rfxEditingActive));
  const consoleRef = useRef(consoleState);
  const liveConsolePropRef = useRef(liveConsoleRef);
  const audioEngineRef = useRef(audioEngine);
  const ledMediaRef = useRef(ledMediaManager);
  const callbacksRef = useRef({
    onPlaceBlock,
    onDeleteBlock,
    onToggleSelectBlock,
    onSelectFxBlock,
    onSelectAnchorBlock,
    onCanvasDoubleTap,
    onAudioMetricsFrame,
    onAutoDjDrop,
    onAutoDjBpmChange,
    onMoveBlock,
    onRotateBlock,
  });

  modeRef.current = mode;
  blocksRef.current = blocks;
  selectedTypeRef.current = selectedBlockType;
  stageCfgRef.current = stageConfig;
  ledCfgRef.current = ledConfig;
  trussCfgRef.current = trussConfig;
  workLightRef.current = workLightEnabled;
  smartSnapRef.current = smartSnapEnabled;
  buildRotXRef.current = effBuildRotX;
  buildRotYRef.current = buildRotY;
  buildRotZRef.current = effBuildRotZ;
  buildPitchFlipRef.current = buildPitchFlip;
  eraserModeRef.current = eraserMode;
  selectModeRef.current = selectMode;
  selectedIdSetRef.current = new Set(selectedBlockIds);
  selectedBlockIdsRef.current = selectedBlockIds;
  selectedFxIdRef.current = selectedFxBlockId;
  pausedRef.current = paused;
  displayPureRef.current = displayPureMode;
  displayAllowBuilderRef.current = displayAllowBuilderScene;
  compactPreviewRef.current = compactPreview;
  remoteAudioPropRef.current = remoteAudioRef;
  remoteBeatPropRef.current = remoteBeatTriggerRef;
  layerVisRef.current = layerVisibility;
  layerLocksRef.current = layerLocks;
  gizmoEnabledRef.current = gizmoEnabled;
  gizmoModeRef.current = gizmoMode;
  gfxQualityRef.current = graphicsQuality;
  customLogoVersionRef.current = customLogoVersion;
  canvasHandlePropRef.current = canvasHandleRef;
  anchorBlockIdRef.current = anchorBlockId;
  anchorContainerPropRef.current = anchorContainerRef;
  rfxEditingActiveRef.current = Boolean(rfxEditingActive);
  consoleRef.current = consoleState;
  liveConsolePropRef.current = liveConsoleRef;
  audioEngineRef.current = audioEngine;
  ledMediaRef.current = ledMediaManager;
  callbacksRef.current = {
    onPlaceBlock,
    onDeleteBlock,
    onToggleSelectBlock,
    onSelectFxBlock,
    onSelectAnchorBlock,
    onCanvasDoubleTap,
    onAudioMetricsFrame,
    onAutoDjDrop,
    onAutoDjBpmChange,
    onMoveBlock,
    onRotateBlock,
  };

  const cameraGoalRef = useRef<{
    active: boolean;
    pos: [number, number, number];
    target: [number, number, number];
  }>({
    active: false,
    pos: CAMERA_PRESETS.front.position,
    target: CAMERA_PRESETS.front.target,
  });

  const stageAnchorsRef = useRef<{
    stageCenter: [number, number, number];
    djFocus: [number, number, number];
  }>({
    stageCenter: [0, 2.35, 0.5],
    djFocus: [0, 2.3, 0.4],
  });

  useEffect(() => {
    if (!cameraPresetRequest) return;
    const preset = CAMERA_PRESETS[cameraPresetRequest.id] ?? CAMERA_PRESETS.front;
    cameraGoalRef.current = {
      active: true,
      pos: preset.position,
      target: preset.target,
    };
    wakeDemandFnRef.current?.();
  }, [cameraPresetRequest]);

  useEffect(() => {
    let djX = 0;
    let djY = 0;
    let djZ = 0;
    let djCount = 0;

    let stageX = 0;
    let stageY = 0;
    let stageZ = 0;
    let stageCount = 0;

    for (const b of blocks) {
      if (b.type === 'dj_deck') {
        djX += b.gx;
        djY += b.gy;
        djZ += b.gz;
        djCount++;
      } else if (b.type === 'stage_block' || b.type === 'led_wall') {
        stageX += b.gx;
        stageY += b.gy;
        stageZ += b.gz;
        stageCount++;
      }
    }

    const avgStageX = stageCount > 0 ? stageX / stageCount : 0;
    const avgStageY = stageCount > 0 ? Math.min(3.4, Math.max(1.8, stageY / stageCount + 1.2)) : 2.35;
    const avgStageZ = stageCount > 0 ? Math.max(-4.5, Math.min(3.5, stageZ / stageCount + 0.8)) : 0.5;

    const focusDjX = djCount > 0 ? djX / djCount : avgStageX;
    const focusDjY = djCount > 0 ? Math.max(1.6, djY / djCount + 1.15) : avgStageY + 0.15;
    const focusDjZ = djCount > 0 ? djZ / djCount + 1.1 : avgStageZ + 0.4;

    stageAnchorsRef.current = {
      stageCenter: [avgStageX, avgStageY, avgStageZ],
      djFocus: [focusDjX, focusDjY, focusDjZ],
    };
  }, [blocks]);

  const syncBlocksFnRef = useRef<(() => void) | null>(null);
  const syncVisualsFnRef = useRef<(() => void) | null>(null);
  const remapLedUvsFnRef = useRef<(() => void) | null>(null);
  const syncGhostShapeFnRef = useRef<(() => void) | null>(null);
  const syncAnchorOverlayFnRef = useRef<(() => void) | null>(null);
  const resumeLoopFnRef = useRef<(() => void) | null>(null);
  const wakeDemandFnRef = useRef<(() => void) | null>(null);
  const resizeFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    syncBlocksFnRef.current?.();
    syncAnchorOverlayFnRef.current?.();
    wakeDemandFnRef.current?.();
  }, [blocks, layerVisibility]);

  useEffect(() => {
    syncVisualsFnRef.current?.();
    syncAnchorOverlayFnRef.current?.();
    wakeDemandFnRef.current?.();
  }, [layerLocks, gizmoEnabled, gizmoMode, graphicsQuality, customLogoVersion]);

  useEffect(() => {
    syncVisualsFnRef.current?.();
    syncAnchorOverlayFnRef.current?.();
    wakeDemandFnRef.current?.();
  }, [
    mode,
    eraserMode,
    selectMode,
    selectedBlockIds,
    selectedFxBlockId,
    anchorBlockId,
    rfxEditingActive,
    consoleState.calibrationPreview,
    consoleState.modelCalibrations,
    consoleState.laserSafetyEnabled,
    consoleState.laserSafetyHeight,
    displayPureMode,
    workLightEnabled,
    consoleState.masterPower,
    consoleState.floorPreset,
    consoleState.skyMood,
    consoleState.builderFloorMode,
    consoleState.cadOutlinesEnabled,
    cameraPresetRequest,
    displayAllowBuilderScene,
  ]);

  useEffect(() => {
    remapLedUvsFnRef.current?.();
    wakeDemandFnRef.current?.();
  }, [ledConfig.mappingMode]);

  useEffect(() => {
    syncGhostShapeFnRef.current?.();
    wakeDemandFnRef.current?.();
  }, [
    selectedBlockType,
    stageConfig,
    ledConfig.width,
    ledConfig.height,
    trussConfig,
    effBuildRotX,
    buildRotY,
    effBuildRotZ,
    buildPitchFlip,
    mode,
    eraserMode,
    selectMode,
    displayPureMode,
    displayAllowBuilderScene,
  ]);

  useEffect(() => {
    resizeFnRef.current?.();
    wakeDemandFnRef.current?.();
    const timer = window.setTimeout(() => resizeFnRef.current?.(), 90);
    return () => window.clearTimeout(timer);
  }, [displayPureMode]);

  useEffect(() => {
    if (!paused) {
      wakeDemandFnRef.current?.();
      resumeLoopFnRef.current?.();
    }
  }, [paused]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    setWebglContextLost(false);

    const initRect = container.getBoundingClientRect();
    const width = Math.max(1, Math.round(initRect.width || container.clientWidth || window.innerWidth));
    const height = Math.max(1, Math.round(initRect.height || container.clientHeight || window.innerHeight));

    const isMobileHint =
      typeof navigator !== 'undefined' &&
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

    let autoRetryTimerId: number | null = null;
    const scheduleContextRetryOrFail = (message: string) => {
      disposeCatalogThumbnailsContext();
      if (webglAutoRetryRef.current < 1) {
        webglAutoRetryRef.current += 1;
        autoRetryTimerId = window.setTimeout(() => {
          setWebglContextLost(false);
          setWebglError(null);
          setCanvasMountEpoch((prev) => prev + 1);
        }, 450);
        return () => {
          if (autoRetryTimerId !== null) window.clearTimeout(autoRetryTimerId);
        };
      }
      setWebglError(message);
      return undefined;
    };

    const targetCanvas = document.createElement('canvas');
    const acquired = acquireSafeWebGLContext(targetCanvas, {
      antialias: false,
      powerPreference: isMobileHint ? 'default' : 'high-performance',
    });
    if (!acquired) {
      return scheduleContextRetryOrFail('__WEBGL_CONTEXT_NULL__');
    }

    const gpuProbe = {
      glRenderer: acquired.glRenderer,
      isSoftwareGl: acquired.isSoftwareGl,
    };
    const isSoftwareGl = gpuProbe.isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas: acquired.canvas,
        context: acquired.gl,
        antialias: false,
        powerPreference: isSoftwareGl || isMobileHint ? 'default' : 'high-performance',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      return scheduleContextRetryOrFail(
        isNullWebglContextError(msg) || !msg
          ? '__WEBGL_CONTEXT_NULL__'
          : msg
      );
    }
    webglAutoRetryRef.current = 0;
    const navProbe = typeof navigator !== 'undefined' ? navigator : undefined;
    let hwMaxAnisotropy = 1;
    try {
      hwMaxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    } catch {
      hwMaxAnisotropy = 1;
    }
    const deviceProfile = detectDevicePerformanceProfile({
      userAgent: navProbe?.userAgent ?? '',
      maxTouchPoints: navProbe?.maxTouchPoints ?? 0,
      minViewportDim: Math.min(window.innerWidth || width, window.innerHeight || height),
      devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
      hardwareConcurrency: navProbe?.hardwareConcurrency ?? 4,
      deviceMemory: (navProbe as unknown as { deviceMemory?: number } | undefined)?.deviceMemory,
      glRenderer: gpuProbe.glRenderer,
      hwMaxAnisotropy,
      isSoftwareGl,
    });
    const initPreset = GRAPHICS_QUALITY_PRESETS[gfxQualityRef.current];
    let activePixelRatio = isSoftwareGl
      ? 1
      : Math.min(deviceProfile.pixelRatio, initPreset.maxDpr);
    setWebglError(null);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(activePixelRatio);
    renderer.setSize(width, height, false);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.shadowMap.enabled = false;
    container.appendChild(renderer.domElement);

    // Pitch-dark concert hall base with subtle procedural studio PMREM env map (skipped on low_mobile Huawei GPUs)
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030305);
    scene.fog = new THREE.FogExp2(0x030305, 0.0085);

    let envRT: THREE.WebGLRenderTarget | null = null;
    if (deviceProfile.enableRoomEnv) {
      try {
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        envRT = pmremGenerator.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        scene.environmentIntensity = 0.55;
        roomEnv.dispose();
        pmremGenerator.dispose();
      } catch {
        // Proceed without PMREM environment if GPU/driver rejects float render targets
      }
    }

    const camera = new THREE.PerspectiveCamera(54, width / height, 0.35, 720);
    camera.position.set(...CAMERA_PRESETS.front.position);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...CAMERA_PRESETS.front.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.zoomSpeed = 1.5;
    controls.rotateSpeed = 0.85;
    controls.screenSpacePanning = true;
    controls.enablePan = true;
    controls.panSpeed = 0.9;
    controls.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };
    controls.minDistance = 1.5;
    controls.maxDistance = 280;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;
    controls.update();

    // 3D Transform Gizmo for dragging or smoothly rotating a single selected fixture in all 3D axes
    const transformControls = new TransformControls(camera, renderer.domElement);
    transformControls.setMode(gizmoModeRef.current);
    transformControls.setSize(0.78);
    transformControls.rotationSnap = null;
    transformControls.translationSnap = null;
    let appliedGizmoMode: 'translate' | 'rotate' = gizmoModeRef.current;
    const transformHelper = transformControls.getHelper();
    transformHelper.visible = false;
    transformHelper.userData.excludeFromBounds = true;
    scene.add(transformHelper);
    let isGizmoDragging = false;
    let attachedGizmoId: string | null = null;
    transformControls.addEventListener('objectChange', () => {
      wakeDemandFnRef.current?.();
    });
    transformControls.addEventListener('dragging-changed', (ev) => {
      const dragging = Boolean((ev as { value?: unknown }).value);
      isGizmoDragging = dragging;
      controls.enabled = !dragging;
      wakeDemandFnRef.current?.();
      if (!dragging && attachedGizmoId && transformControls.object) {
        const obj = transformControls.object;
        if (gizmoModeRef.current === 'rotate') {
          obj.rotation.reorder('YXZ');
          const roundRad = (r: number) => Number(r.toFixed(5));
          const rx = roundRad(obj.rotation.x);
          const ry = roundRad(obj.rotation.y);
          const rz = roundRad(obj.rotation.z);
          obj.rotation.set(rx, ry, rz);
          callbacksRef.current.onRotateBlock?.(attachedGizmoId, rx, ry, rz);
        } else {
          const step = smartSnapRef.current ? 0.5 : 0.05;
          const snap = (v: number) => Math.round(v / step) * step;
          const nx = Math.max(-GRID_HALF_EXTENT, Math.min(GRID_HALF_EXTENT, snap(obj.position.x)));
          const ny = Math.max(0, Math.min(MAX_BUILD_HEIGHT, snap(obj.position.y)));
          const nz = Math.max(-GRID_HALF_EXTENT, Math.min(GRID_HALF_EXTENT, snap(obj.position.z)));
          obj.position.set(nx, ny, nz);
          callbacksRef.current.onMoveBlock?.(attachedGizmoId, nx, ny, nz);
        }
      }
    });

    // Dynamic Stage Key Shadow Light (active on Medium / Ultra hardware WebGL & Daylight Builder Studio)
    const stageShadowKey = new THREE.DirectionalLight(0xdbeafe, 0.35);
    stageShadowKey.position.set(28, 56, 36);
    stageShadowKey.castShadow = false;
    stageShadowKey.shadow.camera.left = -56;
    stageShadowKey.shadow.camera.right = 56;
    stageShadowKey.shadow.camera.top = 56;
    stageShadowKey.shadow.camera.bottom = -56;
    stageShadowKey.shadow.camera.near = 2;
    stageShadowKey.shadow.camera.far = 180;
    stageShadowKey.shadow.bias = -0.0005;
    stageShadowKey.shadow.normalBias = 0.035;
    scene.add(stageShadowKey);
    let appliedGfxTier: GraphicsQualityTier | null = null;

    // Soft Volumetric Ground-Haze Sheets reacting to stage lighting colors (Med / Ultra)
    const createGroundFogTex = () => {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(128, 128, 14, 128, 128, 124);
        g.addColorStop(0, 'rgba(255,255,255,0.42)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.16)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 256, 256);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    };
    const groundFogTex = createGroundFogTex();
    const groundFogGeo = new THREE.PlaneGeometry(46, 32);
    const groundFogMatA = new THREE.MeshBasicMaterial({
      map: groundFogTex,
      color: 0x38bdf8,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const groundFogMatB = new THREE.MeshBasicMaterial({
      map: groundFogTex,
      color: 0xf472b6,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const groundFogMeshA = new THREE.Mesh(groundFogGeo, groundFogMatA);
    groundFogMeshA.rotation.x = -Math.PI / 2;
    groundFogMeshA.position.set(0, 0.24, 4);
    groundFogMeshA.visible = false;
    groundFogMeshA.userData.excludeFromBounds = true;
    const groundFogMeshB = new THREE.Mesh(groundFogGeo, groundFogMatB);
    groundFogMeshB.rotation.x = -Math.PI / 2;
    groundFogMeshB.position.set(0, 0.58, 7);
    groundFogMeshB.visible = false;
    groundFogMeshB.userData.excludeFromBounds = true;
    scene.add(groundFogMeshA, groundFogMeshB);

    // Floating Custom Transparent Artist PNG/SVG Logo Crest
    const logoPlaneGeo = new THREE.PlaneGeometry(7.2, 2.8);
    const logoPlaneMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.96,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const stageLogoMesh = new THREE.Mesh(logoPlaneGeo, logoPlaneMat);
    stageLogoMesh.position.set(0, 10.6, -6.2);
    stageLogoMesh.visible = false;
    stageLogoMesh.userData.excludeFromBounds = true;
    scene.add(stageLogoMesh);
    let syncedLogoVersion = -1;

    // Pending clean PNG snapshot callback executed right after a fresh frame render
    let pendingSnapshot: { scale: 1 | 2; resolve: (url: string | null) => void } | null = null;
    const remoteCursorState = { nx: 0.5, ny: 0.5, visible: false };
    let remoteSetCursorFn: ((nx: number, ny: number, visible: boolean) => RemoteCursorHoverInfo | null) | null =
      null;
    let remoteTriggerClickFn: ((nx: number, ny: number, button: 'left' | 'right') => void) | null =
      null;

    const canvasHandle: StageCanvasHandle = {
      getCanvas: () => renderer.domElement,
      captureSnapshot: (scale = 1) =>
        new Promise((resolve) => {
          if (disposed) {
            resolve(null);
            return;
          }
          pendingSnapshot = { scale, resolve };
          if (!loopRunning && resumeLoopFnRef.current) {
            resumeLoopFnRef.current();
          }
        }),
      setRemoteCursor: (nx, ny, visible) => {
        remoteCursorState.nx = nx;
        remoteCursorState.ny = ny;
        remoteCursorState.visible = visible;
        return remoteSetCursorFn ? remoteSetCursorFn(nx, ny, visible) : null;
      },
      triggerRemoteClick: (nx, ny, button) => {
        remoteTriggerClickFn?.(nx, ny, button);
      },
      applyRemoteCameraDelta: (dAzimuth, dPolar, dZoom, dPanX, dPanY) => {
        if (disposed) return;
        cameraGoalRef.current.active = false;
        _remoteCamOffset.copy(camera.position).sub(controls.target);
        _remoteCamSpherical.setFromVector3(_remoteCamOffset);
        _remoteCamSpherical.theta -= dAzimuth;
        _remoteCamSpherical.phi = Math.max(
          0.08,
          Math.min(controls.maxPolarAngle, _remoteCamSpherical.phi - dPolar)
        );
        if (Math.abs(dZoom) > 1e-5) {
          const factor = Math.exp(dZoom);
          _remoteCamSpherical.radius = Math.max(
            controls.minDistance,
            Math.min(controls.maxDistance, _remoteCamSpherical.radius * factor)
          );
        }
        _remoteCamOffset.setFromSpherical(_remoteCamSpherical);
        camera.position.copy(controls.target).add(_remoteCamOffset);

        if (Math.abs(dPanX) > 1e-5 || Math.abs(dPanY) > 1e-5) {
          const panScale = _remoteCamSpherical.radius * 0.75;
          _remoteCamRight.setFromMatrixColumn(camera.matrix, 0).normalize();
          _remoteCamUp.setFromMatrixColumn(camera.matrix, 1).normalize();
          _remoteCamRight.multiplyScalar(dPanX * panScale);
          _remoteCamUp.multiplyScalar(dPanY * panScale);
          controls.target.add(_remoteCamRight).add(_remoteCamUp);
          camera.position.add(_remoteCamRight).add(_remoteCamUp);
          if (controls.target.y < 0) {
            const lift = -controls.target.y;
            controls.target.y += lift;
            camera.position.y += lift;
          }
        }
        controls.update();
        if (remoteCursorState.visible && remoteSetCursorFn) {
          remoteSetCursorFn(remoteCursorState.nx, remoteCursorState.ny, true);
        }
        wakeDemandFnRef.current?.();
      },
    };
    if (canvasHandlePropRef.current) {
      canvasHandlePropRef.current.current = canvasHandle;
    }

    let isOrbiting = false;
    let wheelPauseUntil = 0;
    controls.addEventListener('start', () => {
      isOrbiting = true;
      cameraGoalRef.current.active = false;
      ghost.group.visible = false;
      wakeDemandFnRef.current?.();
    });
    controls.addEventListener('end', () => {
      isOrbiting = false;
      wakeDemandFnRef.current?.();
    });

    // Builder Work-Light & Architectural Daylight Studio Fill
    const workHemi = new THREE.HemisphereLight(0xf1f5f9, 0x1e293b, 0.6);
    const workKey = new THREE.DirectionalLight(0xf8fafc, 0.55);
    workKey.position.set(12, 24, 16);
    const studioFillLight = new THREE.DirectionalLight(0xdbeafe, 0);
    studioFillLight.position.set(-16, 18, -14);
    scene.add(workHemi, workKey, studioFillLight);
    let appliedDaylightStudio: boolean | null = null;
    let appliedTexturedFloorInStudio: boolean | null = null;
    let appliedCadOutlines: boolean | null = null;
    let allowBlockShadows = false;
    const applyShadowsToRoot = (rootObj: THREE.Object3D, enabled: boolean) => {
      rootObj.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (obj.userData?.excludeFromBounds || obj.userData?.isCollider) return;
          const mat = obj.material as THREE.Material | THREE.Material[] | undefined;
          const singleMat = Array.isArray(mat) ? mat[0] : mat;
          if (singleMat && singleMat.transparent && singleMat.blending === THREE.AdditiveBlending) {
            return;
          }
          obj.castShadow = enabled;
          obj.receiveShadow = enabled;
        }
      });
    };

    let appliedFloorPreset: ArenaFloorId = consoleRef.current.floorPreset ?? 'arena_marley';
    let appliedSkyMood: ArenaSkyMoodId = consoleRef.current.skyMood ?? 'night';
    const stageEnv = buildStageEnvironment(
      deviceProfile.maxAnisotropy,
      appliedFloorPreset,
      appliedSkyMood,
      deviceProfile.useFloorDetailMaps
    );
    scene.add(stageEnv.group);

    // Subtle outdoor/twilight sky mood ambient hemisphere light
    const initSky = getArenaSkyMood(appliedSkyMood);
    const skyAmbientHemi = new THREE.HemisphereLight(
      initSky.ambientSkyHex,
      initSky.ambientGroundHex,
      initSky.ambientIntensity
    );
    scene.add(skyAmbientHemi);
    (scene.background as THREE.Color).setHex(initSky.bgHex);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.setHex(initSky.fogHex);
    }

    // Subtle Audience Laser Safety Horizon Plane (shown only in Config FX & Rig when enabled)
    const safetyHorizonGroup = new THREE.Group();
    safetyHorizonGroup.position.set(0, 1.8, 10.0);
    safetyHorizonGroup.visible = false;
    const safetyPlaneGeo = new THREE.PlaneGeometry(40, 22);
    const safetyPlaneMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.13,
      side: THREE.DoubleSide,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    });
    const safetyPlaneMesh = new THREE.Mesh(safetyPlaneGeo, safetyPlaneMat);
    safetyPlaneMesh.rotation.x = -Math.PI / 2;
    const safetyGrid = new THREE.GridHelper(22, 11, 0xfbbf24, 0xbe123c);
    safetyGrid.scale.set(40 / 22, 1, 1);
    safetyGrid.position.y = 0.008;
    const safetyGridMats = Array.isArray(safetyGrid.material)
      ? safetyGrid.material
      : [safetyGrid.material];
    for (const m of safetyGridMats) {
      m.transparent = true;
      m.opacity = 0.42;
    }
    const safetyEdgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(40, 0.02, 22));
    const safetyEdgeMat = new THREE.LineBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
    });
    const safetyEdge = new THREE.LineSegments(safetyEdgeGeo, safetyEdgeMat);
    safetyHorizonGroup.add(safetyPlaneMesh, safetyGrid, safetyEdge);
    scene.add(safetyHorizonGroup);

    // Subtle architectural truss reflection + unified stage/crowd/flame/LED bounce PointLights (lean count for fast PBR shading)
    const focalTrussBounce = new THREE.PointLight(0x1e5eff, 0, 36, 1.35);
    focalTrussBounce.position.set(0, 6.2, -1.4);
    const stageBounceHemi = new THREE.HemisphereLight(0x00f0ff, 0x04060a, 0);
    // Stage-to-Crowd spill & blinder wash light (0 intensity when blackout/power off so crowd stays pitch dark)
    const crowdStageWash = new THREE.PointLight(0x00f0ff, 0, 42, 1.18);
    crowdStageWash.position.set(0, 4.4, 1.8);
    const flameWashLight = new THREE.PointLight(0xff7722, 0, 56, 1.05);
    flameWashLight.position.set(0, 3.6, 1.4);
    const ledWallBounce = new THREE.PointLight(0x00f0ff, 0, 34, 1.3);
    ledWallBounce.position.set(0, 3.8, -3.5);
    scene.add(focalTrussBounce, stageBounceHemi, crowdStageWash);
    if (!deviceProfile.reducedPointLights) {
      scene.add(flameWashLight, ledWallBounce);
    }

    const glowTexture = createGlowSpriteTexture();

    const ghost = createGhostPreviewGroup();
    const cachedPreviewBox = new THREE.Box3();
    const unrotBoxCache = new Map<string, THREE.Box3>();

    const getCachedUnrotBox = (): THREE.Box3 => {
      const bType = selectedTypeRef.current;
      const st = stageCfgRef.current;
      const ld = ledCfgRef.current;
      const tr = trussCfgRef.current;
      const sig = `${bType}|${st.shape}|${st.scaleW}|${st.scaleH}|${ld.width}|${ld.height}|${tr.spanLength}|${tr.whiteCanopy ? 1 : 0}`;
      let box = unrotBoxCache.get(sig);
      if (!box) {
        const tmp = createVoxelBlockInstance(
          {
            id: '__preview__',
            type: bType,
            gx: 0,
            gy: 0,
            gz: 0,
            rotY: 0,
            shape: st.shape,
            scaleW: st.scaleW,
            scaleH: st.scaleH,
            ledW: ld.width,
            ledH: ld.height,
            trussLen: tr.spanLength,
            whiteCanopy: tr.whiteCanopy,
          },
          glowTexture
        );
        box = new THREE.Box3();
        computeSolidWorldBox(tmp.root, box);
        tmp.dispose();
        unrotBoxCache.set(sig, box);
      }
      _unrotatedPreviewBox.copy(box);
      return _unrotatedPreviewBox;
    };

    const computePreviewBounds = (): THREE.Box3 => {
      const unrot = getCachedUnrotBox();
      computeRotatedPreviewBox(
        unrot,
        buildRotXRef.current,
        buildRotYRef.current,
        buildRotZRef.current,
        cachedPreviewBox
      );
      return unrot;
    };

    const initialUnrot = computePreviewBounds();
    ghost.setShape(
      selectedTypeRef.current,
      stageCfgRef.current,
      ledCfgRef.current,
      trussCfgRef.current,
      initialUnrot
    );
    ghost.group.visible = false;
    scene.add(ghost.group);

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    if (deviceProfile.enableComposer && !isSoftwareGl) {
      try {
        composer = new EffectComposer(renderer);
        composer.setPixelRatio(activePixelRatio);
        composer.setSize(width, height);
        composer.addPass(new RenderPass(scene, camera));

        const bloomResFactor = 0.5 * deviceProfile.bloomResolutionScale;
        bloomPass = new UnrealBloomPass(
          new THREE.Vector2(
            Math.max(1, Math.floor(width * bloomResFactor)),
            Math.max(1, Math.floor(height * bloomResFactor))
          ),
          consoleRef.current.bloomStrength,
          0.6,
          0.85
        );
        composer.addPass(bloomPass);
        composer.addPass(new OutputPass());
      } catch {
        composer?.dispose();
        composer = null;
        bloomPass = null;
      }
    }

    const instancedBatcher = createInstancedStageBatcher(scene, {
      crowdDensityRatio: deviceProfile.crowdDensityRatio,
    });
    const arenaFx = createArenaFxSystems(scene, glowTexture, {
      reducedPointLights: deviceProfile.reducedPointLights,
    });
    const hitSpotPool = createLaserHitSpotPool(scene, glowTexture);
    const bounceBeamPool = createLaserBounceBeamPool(scene);
    const proAtmo = createProAtmosphereFx(scene, glowTexture);
    let kineticWaveWasActive = false;
    let projectionMappingWasActive = false;
    let autoCamTimer = 0;
    let autoCamCurrent: CameraPresetId = 'front';
    let fpvWasActive = false;
    const projMapOriginals = new WeakMap<
      THREE.MeshStandardMaterial,
      { emissiveMap: THREE.Texture | null; emissiveHex: number; emissiveIntensity: number }
    >();
    const solidColliders: SolidColliderObb[] = [];
    const blockMap = new Map<string, VoxelBlockInstance>();
    const blockVisualTargets = new Map<
      string,
      { pos: THREE.Vector3; quat: THREE.Quaternion; active: boolean }
    >();
    let ghostHasTarget = false;
    const blocksGroup = new THREE.Group();
    scene.add(blocksGroup);
    const hitBoxesCache: THREE.Object3D[] = [];

    const syncSelectionAndModeVisuals = () => {
      const effectiveDisplayPure = Boolean(displayPureRef.current && !displayAllowBuilderRef.current);
      const inBuilder = modeRef.current === 'builder' && !effectiveDisplayPure;
      const selectedSet = selectedIdSetRef.current;
      const fxSelectedId = selectedFxIdRef.current;
      const anchorId = anchorBlockIdRef.current;
      const rfxActive = rfxEditingActiveRef.current;

      for (const [id, inst] of blockMap.entries()) {
        if (inBuilder && rfxActive && fxSelectedId === id) {
          applyInstanceHighlight(inst, 'fx_selected');
        } else if (inBuilder && selectedSet.has(id)) {
          applyInstanceHighlight(inst, 'selected');
        } else if (inBuilder && anchorId === id) {
          applyInstanceHighlight(inst, 'fx_hover');
        } else {
          applyInstanceHighlight(inst, 'none');
        }
      }

      stageEnv.setGridVisible(inBuilder);
      if (!inBuilder || eraserModeRef.current || selectModeRef.current) {
        ghost.group.visible = false;
        ghostHasTarget = false;
      }
      if (remoteCursorState.visible && remoteSetCursorFn) {
        remoteSetCursorFn(remoteCursorState.nx, remoteCursorState.ny, true);
      }
    };

    const syncBlocks = () => {
      const nextList = blocksRef.current;
      const nextIds = new Set(nextList.map((b) => b.id));

      for (const [id, inst] of blockMap.entries()) {
        if (!nextIds.has(id)) {
          blocksGroup.remove(inst.root);
          inst.dispose();
          blockMap.delete(id);
          blockVisualTargets.delete(id);
        }
      }

      for (const item of nextList) {
        let inst = blockMap.get(item.id);
        if (!inst) {
          inst = createVoxelBlockInstance(item, glowTexture);
          inst.root.position.set(item.gx, item.gy, item.gz);
          inst.root.rotation.order = 'YXZ';
          inst.root.rotation.set(item.rotX ?? 0, item.rotY, item.rotZ ?? 0);
          if (allowBlockShadows) {
            applyShadowsToRoot(inst.root, true);
          }
          blocksGroup.add(inst.root);
          blockMap.set(item.id, inst);
          blockVisualTargets.set(item.id, {
            pos: new THREE.Vector3(item.gx, item.gy, item.gz),
            quat: new THREE.Quaternion().setFromEuler(
              new THREE.Euler(item.rotX ?? 0, item.rotY, item.rotZ ?? 0, 'YXZ')
            ),
            active: false,
          });
        } else {
          inst.data = item;
          inst.root.rotation.order = 'YXZ';
          let vt = blockVisualTargets.get(item.id);
          if (!vt) {
            vt = {
              pos: new THREE.Vector3(item.gx, item.gy, item.gz),
              quat: new THREE.Quaternion(),
              active: false,
            };
            blockVisualTargets.set(item.id, vt);
          }
          vt.pos.set(item.gx, item.gy, item.gz);
          _rotEuler.set(item.rotX ?? 0, item.rotY, item.rotZ ?? 0, 'YXZ');
          vt.quat.setFromEuler(_rotEuler);

          const isActivelyGizmoDragged = isGizmoDragging && attachedGizmoId === item.id;
          if (isActivelyGizmoDragged) {
            vt.active = false;
          } else {
            const posMoved = inst.root.position.distanceToSquared(vt.pos) > 1e-6;
            const rotMoved = 1 - Math.abs(inst.root.quaternion.dot(vt.quat)) > 1e-6;
            vt.active = posMoved || rotMoved;
          }
        }
      }

      hitBoxesCache.length = 0;
      for (const inst of blockMap.values()) {
        if (inst.hitBox.userData?.isCollider === true) {
          hitBoxesCache.push(inst.hitBox);
        }
      }

      const visFlags = layerVisRef.current;
      for (const inst of blockMap.values()) {
        if (visFlags) {
          inst.root.visible = visFlags[classifyBlockLayer(inst.data.type)] !== false;
        }
      }
      const visibleBatchBlocks = visFlags
        ? nextList.filter((b) => visFlags[classifyBlockLayer(b.type)] !== false)
        : nextList;
      instancedBatcher.syncBlocks(visibleBatchBlocks);

      remapLedWallGroupUvs(blockMap.values(), ledCfgRef.current.mappingMode ?? 'unified');

      // Link live pyro flame cannon emitters strictly to placed flame_cannon blocks
      // & link aerial firework mortar racks / mine boxes + rebuild real-time solid laser OBB colliders
      const placedFlameCannons: Array<{
        x: number;
        y: number;
        z: number;
        dirX: number;
        dirY: number;
        dirZ: number;
        blockId: string;
        fxConfig?: typeof nextList[number]['fxConfig'];
      }> = [];
      const placedMortars: MortarAnchor[] = [];
      solidColliders.length = 0;

      for (const b of nextList) {
        if (b.type === 'flame_cannon') {
          _rotEuler.set(b.rotX ?? 0, b.rotY, b.rotZ ?? 0, 'YXZ');
          _rotMat.makeRotationFromEuler(_rotEuler);
          _newRotPos.set(0, 0.58, 0).applyMatrix4(_rotMat);
          _newRotNorm.set(0, 1, 0).applyMatrix4(_rotMat).normalize();
          placedFlameCannons.push({
            x: b.gx + _newRotPos.x,
            y: b.gy + _newRotPos.y,
            z: b.gz + _newRotPos.z,
            dirX: _newRotNorm.x,
            dirY: _newRotNorm.y,
            dirZ: _newRotNorm.z,
            blockId: b.id,
            fxConfig: b.fxConfig,
          });
        } else if (isFireworkMortarType(b.type)) {
          _rotEuler.set(b.rotX ?? 0, b.rotY, b.rotZ ?? 0, 'YXZ');
          _rotMat.makeRotationFromEuler(_rotEuler);
          const launchLocalY =
            b.type === 'pyro_mine_box'
              ? 0.48
              : b.type === 'pyro_truss_pod'
              ? 0.44
              : b.type === 'pyro_fan_rack'
              ? 0.94
              : 1.06;
          _newRotPos.set(0, launchLocalY, 0).applyMatrix4(_rotMat);
          _newRotNorm.set(0, 1, 0).applyMatrix4(_rotMat).normalize();
          placedMortars.push({
            x: b.gx + _newRotPos.x,
            y: b.gy + _newRotPos.y,
            z: b.gz + _newRotPos.z,
            dirX: _newRotNorm.x,
            dirY: _newRotNorm.y,
            dirZ: _newRotNorm.z,
            isMine: b.type === 'pyro_mine_box',
            isFan: b.type === 'pyro_fan_rack',
            isTrussPod: b.type === 'pyro_truss_pod',
          });
        }

        if (isLaserOccludingBlockType(b.type)) {
          const inst = blockMap.get(b.id);
          if (inst) {
            const localBox = inst.root.userData?.localSolidBox as THREE.Box3 | undefined;
            const minX = localBox ? localBox.min.x : -inst.boxW * 0.5;
            let minY = localBox ? localBox.min.y : 0;
            const minZ = localBox ? localBox.min.z : -inst.boxD * 0.5;
            const maxX = localBox ? localBox.max.x : inst.boxW * 0.5;
            const maxY = localBox ? localBox.max.y : inst.boxH;
            const maxZ = localBox ? localBox.max.z : inst.boxD * 0.5;

            // Overhead stage roof canopies only occlude lasers at their top canopy slab, not empty air underneath
            if (b.type === 'stage_roof' || b.type === 'truss_pyramid_roof') {
              minY = Math.max(minY, maxY - Math.min(0.45, (maxY - minY) * 0.35));
            }
            const obb = buildSolidColliderObb(
              b.id,
              b.gx,
              b.gy,
              b.gz,
              b.rotY,
              minX,
              minY,
              minZ,
              maxX,
              maxY,
              maxZ
            );
            if (obb) {
              if (b.type === 'laser_bounce_mirror') {
                obb.isMirror = true;
              }
              solidColliders.push(obb);
            }
          }
        }
      }
      arenaFx.setFlameCannonAnchors(placedFlameCannons);
      arenaFx.setMortarAnchors(placedMortars);

      syncSelectionAndModeVisuals();
    };

    const syncGhostShape = () => {
      const unrot = computePreviewBounds();
      ghost.setShape(
        selectedTypeRef.current,
        stageCfgRef.current,
        ledCfgRef.current,
        trussCfgRef.current,
        unrot
      );
      _rotEuler.set(buildRotXRef.current, buildRotYRef.current, buildRotZRef.current, 'YXZ');
      _ghostTargetQuat.setFromEuler(_rotEuler);
      if (!ghost.group.visible) {
        ghost.group.rotation.order = 'YXZ';
        ghost.group.quaternion.copy(_ghostTargetQuat);
      }
      const effectiveDisplayPure = Boolean(displayPureRef.current && !displayAllowBuilderRef.current);
      if (
        modeRef.current !== 'builder' ||
        effectiveDisplayPure ||
        eraserModeRef.current ||
        selectModeRef.current
      ) {
        ghost.group.visible = false;
        ghostHasTarget = false;
      } else if (remoteCursorState.visible && remoteSetCursorFn) {
        remoteSetCursorFn(remoteCursorState.nx, remoteCursorState.ny, true);
      }
    };

    const syncAnchorOverlay = () => {
      const anchorEl = anchorContainerPropRef.current?.current ?? null;
      if (!anchorEl) return;
      const effectiveDisplayPureAnchor = Boolean(
        displayPureRef.current && !displayAllowBuilderRef.current
      );
      const targetId =
        modeRef.current === 'builder' && !effectiveDisplayPureAnchor
          ? anchorBlockIdRef.current
          : null;
      const anchorInst = targetId ? blockMap.get(targetId) : undefined;
      if (anchorInst && anchorInst.root.visible) {
        const vw = container?.clientWidth || renderer.domElement.clientWidth || window.innerWidth;
        const vh = container?.clientHeight || renderer.domElement.clientHeight || window.innerHeight;
        _anchorWorldPos.set(
          anchorInst.root.position.x + Math.min(1.8, Math.max(0.35, anchorInst.boxW * 0.35)),
          anchorInst.root.position.y + Math.min(4.6, anchorInst.boxH + 0.55),
          anchorInst.root.position.z
        );
        camera.updateMatrixWorld();
        _anchorNdcPos.copy(_anchorWorldPos).project(camera);
        if (_anchorNdcPos.z >= -1 && _anchorNdcPos.z <= 1) {
          const rawPx = (_anchorNdcPos.x * 0.5 + 0.5) * vw;
          const rawPy = (-_anchorNdcPos.y * 0.5 + 0.5) * vh;
          const px = Math.round(Math.max(12, Math.min(vw - 210, rawPx)));
          const py = Math.round(Math.max(98, Math.min(vh - 96, rawPy)));
          if (anchorEl.style.display !== 'flex') anchorEl.style.display = 'flex';
          anchorEl.style.transform = `translate3d(${px}px, ${py}px, 0) translateY(-100%)`;
        } else if (anchorEl.style.display !== 'none') {
          anchorEl.style.display = 'none';
        }
      } else if (anchorEl.style.display !== 'none') {
        anchorEl.style.display = 'none';
      }
    };

    syncBlocksFnRef.current = syncBlocks;
    syncVisualsFnRef.current = syncSelectionAndModeVisuals;
    remapLedUvsFnRef.current = () => {
      remapLedWallGroupUvs(blockMap.values(), ledCfgRef.current.mappingMode ?? 'unified');
    };
    syncGhostShapeFnRef.current = syncGhostShape;
    syncAnchorOverlayFnRef.current = syncAnchorOverlay;
    syncBlocks();

    const raycaster = new THREE.Raycaster();
    const activePointers = new Set<number>();
    let multiTouchGesture = false;
    let pointerDownState = { x: 0, y: 0, time: 0, pointerId: -1 };
    let hoveredBlockId: string | null = null;

    const updatePointer = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const resolveVoxelTarget = (
      clientX: number,
      clientY: number
    ): {
      hitBlockId: string | null;
      placePos: [number, number, number] | null;
      placeRot: [number, number, number];
      snapLocked: boolean;
    } => {
      computePreviewBounds();
      const defaultRot: [number, number, number] = [
        buildRotXRef.current,
        buildRotYRef.current,
        buildRotZRef.current,
      ];

      updatePointer(clientX, clientY);
      raycaster.setFromCamera(_pointer, camera);

      const visibleHitBoxes = layerVisRef.current
        ? hitBoxesCache.filter((hb) => {
            const bid = hb.userData.blockId as string | undefined;
            const inst = bid ? blockMap.get(bid) : undefined;
            if (!inst) return false;
            return layerVisRef.current?.[classifyBlockLayer(inst.data.type)] !== false;
          })
        : hitBoxesCache;
      const blockHits = raycaster.intersectObjects(visibleHitBoxes, false);
      const floorHits = blockHits.length === 0 ? raycaster.intersectObject(stageEnv.floorTarget, false) : [];

      if (blockHits.length === 0 && floorHits.length === 0) {
        return { hitBlockId: null, placePos: null, placeRot: defaultRot, snapLocked: false };
      }

      const hasBlockHit = blockHits.length > 0;
      const hit = hasBlockHit ? blockHits[0] : null;
      const hitId = hit ? (hit.object.userData.blockId as string) : null;
      const hitInst = hitId ? blockMap.get(hitId) ?? null : null;
      _cursorPt.copy(hit ? hit.point : floorHits[0].point);

      const hasHitFace = Boolean(hit && hit.face);
      if (hit && hit.face) {
        _normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
      }

      // 1. Unified Edge-to-Edge Magnetic Snap (Full 3D YXZ & Smooth Inclined Trusses)
      if (smartSnapRef.current) {
        const snap = solveMagneticSnap({
          selectedType: selectedTypeRef.current,
          stageConfig: stageCfgRef.current,
          ledConfig: ledCfgRef.current,
          trussSpanLength: trussCfgRef.current.spanLength,
          rotX: buildRotXRef.current,
          rotY: buildRotYRef.current,
          rotZ: buildRotZRef.current,
          cursorPt: [_cursorPt.x, _cursorPt.y, _cursorPt.z],
          hitBlockId: hitId,
          hitNormal: hasHitFace ? [_normal.x, _normal.y, _normal.z] : null,
          existingBlocks: blocksRef.current,
          previewLocalMinY: cachedPreviewBox.min.y,
          gridHalfExtent: GRID_HALF_EXTENT,
        });
        if (snap) {
          return {
            hitBlockId: hitId,
            placePos: [snap.x, snap.y, snap.z],
            placeRot: [snap.rotX, snap.rotY, snap.rotZ],
            snapLocked: true,
          };
        }
      }

      // 2. Multi-Face Surface Rigging (Supports both Orthogonal & Smooth Inclined Truss Faces)
      if (hit && hitInst && hasHitFace) {
        const ax = Math.abs(_normal.x);
        const ay = Math.abs(_normal.y);
        const az = Math.abs(_normal.z);
        const maxAxis = Math.max(ax, ay, az);
        const hitBlockTilted =
          Math.abs(hitInst.data.rotX ?? 0) > 0.02 || Math.abs(hitInst.data.rotZ ?? 0) > 0.02;
        const isInclinedFace = maxAxis < 0.985 || hitBlockTilted;

        let rx = 0;
        let ry = 0;
        let rz = 0;
        if (ay >= ax && ay >= az) ry = _normal.y >= 0 ? 1 : -1;
        else if (ax >= az) rx = _normal.x >= 0 ? 1 : -1;
        else rz = _normal.z >= 0 ? 1 : -1;

        const [attRotX, attRotY, attRotZ] = resolveSurfaceRotation(
          selectedTypeRef.current,
          rx,
          ry,
          rz,
          hitInst.data.type,
          buildRotXRef.current,
          buildRotYRef.current,
          buildRotZRef.current,
          buildPitchFlipRef.current,
          isInclinedFace ? _normal : null
        );
        computeRotatedPreviewBox(_unrotatedPreviewBox, attRotX, attRotY, attRotZ, _rotatedPreviewBox);

        // Flush support-projection placement along arbitrary 3D inclined surface normal
        if (isInclinedFace) {
          _rotEuler.set(attRotX, attRotY, attRotZ, 'YXZ');
          _rotMat.makeRotationFromEuler(_rotEuler);
          _invRotMat.copy(_rotMat).transpose();
          _localNorm.copy(_normal).applyMatrix4(_invRotMat).normalize();

          const minProj =
            (_localNorm.x >= 0 ? _unrotatedPreviewBox.min.x : _unrotatedPreviewBox.max.x) *
              _localNorm.x +
            (_localNorm.y >= 0 ? _unrotatedPreviewBox.min.y : _unrotatedPreviewBox.max.y) *
              _localNorm.y +
            (_localNorm.z >= 0 ? _unrotatedPreviewBox.min.z : _unrotatedPreviewBox.max.z) *
              _localNorm.z;

          const nx = Number((hit.point.x - _normal.x * minProj).toFixed(4));
          const ny = Number((hit.point.y - _normal.y * minProj).toFixed(4));
          const nz = Number((hit.point.z - _normal.z * minProj).toFixed(4));
          const valid =
            Math.abs(nx) <= GRID_HALF_EXTENT &&
            Math.abs(nz) <= GRID_HALF_EXTENT &&
            ny + _rotatedPreviewBox.min.y >= -0.35 &&
            ny <= MAX_BUILD_HEIGHT;
          return {
            hitBlockId: hitId,
            placePos: valid ? [nx, ny, nz] : null,
            placeRot: [attRotX, attRotY, attRotZ],
            snapLocked: true,
          };
        }

        computeSolidWorldBox(hitInst.root, _existingBox);

        const exCenterX = (_existingBox.min.x + _existingBox.max.x) / 2;
        const exCenterZ = (_existingBox.min.z + _existingBox.max.z) / 2;
        const exW = _existingBox.max.x - _existingBox.min.x;
        const exH = _existingBox.max.y - _existingBox.min.y;
        const exD = _existingBox.max.z - _existingBox.min.z;
        const newW = _rotatedPreviewBox.max.x - _rotatedPreviewBox.min.x;
        const newH = _rotatedPreviewBox.max.y - _rotatedPreviewBox.min.y;
        const newD = _rotatedPreviewBox.max.z - _rotatedPreviewBox.min.z;
        const newOffX = (_rotatedPreviewBox.min.x + _rotatedPreviewBox.max.x) / 2;
        const newOffY = (_rotatedPreviewBox.min.y + _rotatedPreviewBox.max.y) / 2;
        const newOffZ = (_rotatedPreviewBox.min.z + _rotatedPreviewBox.max.z) / 2;
        const stepFactorX = newW <= 1.2 ? 2 : 1;
        const stepFactorZ = newD <= 1.2 ? 2 : 1;
        const minFloorY = Number((-_rotatedPreviewBox.min.y).toFixed(4));

        let nx = hitInst.data.gx;
        let ny = hitInst.data.gy;
        let nz = hitInst.data.gz;

        if (ry > 0) {
          // Top (+Y) face: upright on top
          ny = Number((_existingBox.max.y - _rotatedPreviewBox.min.y).toFixed(4));
          nx =
            exW > 1.15
              ? Number(
                  (
                    exCenterX +
                    Math.round((hit.point.x - exCenterX) * stepFactorX) / stepFactorX -
                    newOffX
                  ).toFixed(4)
                )
              : Number((exCenterX - newOffX).toFixed(4));
          nz =
            exD > 1.15
              ? Number(
                  (
                    exCenterZ +
                    Math.round((hit.point.z - exCenterZ) * stepFactorZ) / stepFactorZ -
                    newOffZ
                  ).toFixed(4)
                )
              : Number((exCenterZ - newOffZ).toFixed(4));
        } else if (ry < 0) {
          // Bottom (-Y) face: under-hung flush beneath overhead horizontal trusses
          ny = Math.max(
            minFloorY,
            Number((_existingBox.min.y - _rotatedPreviewBox.max.y).toFixed(4))
          );
          nx =
            exW > 1.15
              ? Number(
                  (
                    exCenterX +
                    Math.round((hit.point.x - exCenterX) * stepFactorX) / stepFactorX -
                    newOffX
                  ).toFixed(4)
                )
              : Number((exCenterX - newOffX).toFixed(4));
          nz =
            exD > 1.15
              ? Number(
                  (
                    exCenterZ +
                    Math.round((hit.point.z - exCenterZ) * stepFactorZ) / stepFactorZ -
                    newOffZ
                  ).toFixed(4)
                )
              : Number((exCenterZ - newOffZ).toFixed(4));
        } else if (rx !== 0) {
          // Left/Right (±X) side faces: flush against face with zero gap
          nx =
            rx > 0
              ? Number((_existingBox.max.x - _rotatedPreviewBox.min.x).toFixed(4))
              : Number((_existingBox.min.x - _rotatedPreviewBox.max.x).toFixed(4));
          if (isRigFixtureType(selectedTypeRef.current)) {
            const rawTargetCy =
              exH > newH + 0.15
                ? Math.round(hit.point.y * 4) / 4
                : (_existingBox.min.y + _existingBox.max.y) / 2;
            const clampedCy =
              exH > newH + 0.15
                ? Math.min(
                    _existingBox.max.y - newH * 0.25,
                    Math.max(_existingBox.min.y + newH * 0.25, rawTargetCy)
                  )
                : (_existingBox.min.y + _existingBox.max.y) / 2;
            ny = Math.max(minFloorY, Number((clampedCy - newOffY).toFixed(4)));
          } else {
            ny = Math.max(
              minFloorY,
              Number((_existingBox.min.y - _rotatedPreviewBox.min.y).toFixed(4))
            );
          }
          nz =
            exD > 1.15
              ? Number(
                  (
                    exCenterZ +
                    Math.round((hit.point.z - exCenterZ) * stepFactorZ) / stepFactorZ -
                    newOffZ
                  ).toFixed(4)
                )
              : Number((exCenterZ - newOffZ).toFixed(4));
        } else if (rz !== 0) {
          // Front/Back (±Z) side faces: flush against face with zero gap
          nz =
            rz > 0
              ? Number((_existingBox.max.z - _rotatedPreviewBox.min.z).toFixed(4))
              : Number((_existingBox.min.z - _rotatedPreviewBox.max.z).toFixed(4));
          if (isRigFixtureType(selectedTypeRef.current)) {
            const rawTargetCy =
              exH > newH + 0.15
                ? Math.round(hit.point.y * 4) / 4
                : (_existingBox.min.y + _existingBox.max.y) / 2;
            const clampedCy =
              exH > newH + 0.15
                ? Math.min(
                    _existingBox.max.y - newH * 0.25,
                    Math.max(_existingBox.min.y + newH * 0.25, rawTargetCy)
                  )
                : (_existingBox.min.y + _existingBox.max.y) / 2;
            ny = Math.max(minFloorY, Number((clampedCy - newOffY).toFixed(4)));
          } else {
            ny = Math.max(
              minFloorY,
              Number((_existingBox.min.y - _rotatedPreviewBox.min.y).toFixed(4))
            );
          }
          nx =
            exW > 1.15
              ? Number(
                  (
                    exCenterX +
                    Math.round((hit.point.x - exCenterX) * stepFactorX) / stepFactorX -
                    newOffX
                  ).toFixed(4)
                )
              : Number((exCenterX - newOffX).toFixed(4));
        }

        const valid =
          Math.abs(nx) <= GRID_HALF_EXTENT &&
          Math.abs(nz) <= GRID_HALF_EXTENT &&
          ny + _rotatedPreviewBox.min.y >= -0.02 &&
          ny <= MAX_BUILD_HEIGHT;
        return {
          hitBlockId: hitId,
          placePos: valid ? [nx, ny, nz] : null,
          placeRot: [attRotX, attRotY, attRotZ],
          snapLocked: false,
        };
      }

      if (hitId) {
        return { hitBlockId: hitId, placePos: null, placeRot: defaultRot, snapLocked: false };
      }

      // 3. Floor Placement (exact Box3 bottom flush to y = 0.00, facing +Z by default)
      if (floorHits.length > 0) {
        const pt = floorHits[0].point;
        const gx = Math.round(pt.x);
        const gz = Math.round(pt.z);
        const gy = Number((-cachedPreviewBox.min.y).toFixed(4));
        if (Math.abs(gx) <= GRID_HALF_EXTENT && Math.abs(gz) <= GRID_HALF_EXTENT) {
          return { hitBlockId: null, placePos: [gx, gy, gz], placeRot: defaultRot, snapLocked: false };
        }
      }

      return { hitBlockId: null, placePos: null, placeRot: defaultRot, snapLocked: false };
    };

    const restoreBlockHighlight = (id: string) => {
      const inst = blockMap.get(id);
      if (!inst) return;
      const isBuilderSel = modeRef.current === 'builder' && selectedIdSetRef.current.has(id);
      const effectiveDisplayPure = Boolean(displayPureRef.current && !displayAllowBuilderRef.current);
      if (modeRef.current === 'builder' && !effectiveDisplayPure) {
        if (rfxEditingActiveRef.current && selectedFxIdRef.current === id) {
          applyInstanceHighlight(inst, 'fx_selected');
          return;
        }
        if (isBuilderSel) {
          applyInstanceHighlight(inst, 'selected');
          return;
        }
        if (anchorBlockIdRef.current === id) {
          applyInstanceHighlight(inst, 'fx_hover');
          return;
        }
      }
      applyInstanceHighlight(inst, 'none');
    };

    const updateHoverVisuals = (
      clientX: number,
      clientY: number,
      isRemote = false
    ): RemoteCursorHoverInfo | null => {
      const effectiveDisplayPure = Boolean(displayPureRef.current && !displayAllowBuilderRef.current);
      if (
        !isRemote &&
        (isOrbiting || activePointers.size > 0 || multiTouchGesture || performance.now() < wheelPauseUntil)
      ) {
        ghost.group.visible = false;
        return null;
      }
      if (modeRef.current !== 'builder' || effectiveDisplayPure) {
        ghost.group.visible = false;
        if (hoveredBlockId) {
          restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = null;
        }
        renderer.domElement.style.cursor = 'grab';
        return null;
      }

      const { hitBlockId, placePos, placeRot, snapLocked } = resolveVoxelTarget(clientX, clientY);

      if (eraserModeRef.current) {
        ghost.group.visible = false;
        if (hoveredBlockId !== hitBlockId) {
          if (hoveredBlockId) restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = hitBlockId;
          if (hoveredBlockId) {
            const inst = blockMap.get(hoveredBlockId);
            if (inst) applyInstanceHighlight(inst, 'eraser');
          }
        }
        renderer.domElement.style.cursor = hitBlockId ? 'not-allowed' : 'grab';
      } else if (selectModeRef.current) {
        ghost.group.visible = false;
        if (hoveredBlockId !== hitBlockId) {
          if (hoveredBlockId) restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = hitBlockId;
          if (hoveredBlockId) {
            const inst = blockMap.get(hoveredBlockId);
            if (inst) {
              const isSelected = selectedIdSetRef.current.has(hoveredBlockId);
              applyInstanceHighlight(inst, isSelected ? 'selected' : 'select_hover');
            }
          }
        }
        renderer.domElement.style.cursor = hitBlockId ? 'pointer' : 'grab';
      } else {
        if (hoveredBlockId) {
          restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = null;
        }
        if (placePos) {
          const wasHidden = !ghost.group.visible;
          ghost.group.visible = true;
          ghost.setSnapLock(snapLocked);
          _ghostTargetPos.set(placePos[0], placePos[1], placePos[2]);
          _rotEuler.set(placeRot[0], placeRot[1], placeRot[2], 'YXZ');
          _ghostTargetQuat.setFromEuler(_rotEuler);
          ghost.group.rotation.order = 'YXZ';
          if (wasHidden || !ghostHasTarget) {
            ghost.group.position.copy(_ghostTargetPos);
            ghost.group.quaternion.copy(_ghostTargetQuat);
            ghostHasTarget = true;
          }
          renderer.domElement.style.cursor = 'crosshair';
        } else {
          ghost.group.visible = false;
          ghostHasTarget = false;
          renderer.domElement.style.cursor = 'grab';
        }
      }
      return {
        hitBlockId,
        coords: placePos
          ? [
              Number(placePos[0].toFixed(2)),
              Number(placePos[1].toFixed(2)),
              Number(placePos[2].toFixed(2)),
            ]
          : null,
        snapLocked,
      };
    };

    remoteSetCursorFn = (nx, ny, visible) => {
      wakeDemandFnRef.current?.();
      if (!visible) {
        ghost.group.visible = false;
        ghostHasTarget = false;
        if (hoveredBlockId) {
          restoreBlockHighlight(hoveredBlockId);
          hoveredBlockId = null;
        }
        return null;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const clientX = rect.left + Math.max(0, Math.min(1, nx)) * rect.width;
      const clientY = rect.top + Math.max(0, Math.min(1, ny)) * rect.height;
      return updateHoverVisuals(clientX, clientY, true);
    };

    remoteTriggerClickFn = (nx, ny, button) => {
      wakeDemandFnRef.current?.();
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const clientX = rect.left + Math.max(0, Math.min(1, nx)) * rect.width;
      const clientY = rect.top + Math.max(0, Math.min(1, ny)) * rect.height;

      if (modeRef.current !== 'builder' || isGizmoDragging) return;
      const { hitBlockId, placePos, placeRot } = resolveVoxelTarget(clientX, clientY);
      const isHitLocked = (() => {
        if (!hitBlockId || !layerLocksRef.current) return false;
        const inst = blockMap.get(hitBlockId);
        if (!inst) return false;
        return Boolean(layerLocksRef.current[classifyBlockLayer(inst.data.type)]);
      })();

      if (button === 'right') {
        if (hitBlockId && !isHitLocked) {
          callbacksRef.current.onDeleteBlock(hitBlockId);
        }
        return;
      }

      if (eraserModeRef.current) {
        if (hitBlockId && !isHitLocked) {
          callbacksRef.current.onDeleteBlock(hitBlockId);
        }
        return;
      }

      if (selectModeRef.current) {
        if (hitBlockId && !isHitLocked) {
          callbacksRef.current.onToggleSelectBlock(hitBlockId);
        }
        return;
      }

      if (placePos) {
        callbacksRef.current.onPlaceBlock(
          placePos[0],
          placePos[1],
          placePos[2],
          placeRot[0],
          placeRot[1],
          placeRot[2]
        );
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      wakeDemandFnRef.current?.();
      activePointers.add(e.pointerId);
      if (activePointers.size > 1) {
        multiTouchGesture = true;
        return;
      }
      if (e.isPrimary) {
        multiTouchGesture = false;
        pointerDownState = {
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
          pointerId: e.pointerId,
        };
      }
    };

    const onPointerCancel = (e: PointerEvent) => {
      wakeDemandFnRef.current?.();
      activePointers.delete(e.pointerId);
      if (activePointers.size === 0) {
        multiTouchGesture = false;
        isOrbiting = false;
      }
    };

    let displayTapTracker: DoubleTapTrackerState = { lastTime: 0, lastX: 0, lastY: 0 };
    let lastDoubleTapAt = 0;

    const onPointerUp = (e: PointerEvent) => {
      wakeDemandFnRef.current?.();
      activePointers.delete(e.pointerId);
      const wasMulti = multiTouchGesture;
      if (activePointers.size === 0) {
        multiTouchGesture = false;
        isOrbiting = false;
      }

      if (displayPureRef.current) {
        if (!wasMulti && e.isPrimary && e.pointerId === pointerDownState.pointerId) {
          const now = performance.now();
          const moveDist = Math.hypot(e.clientX - pointerDownState.x, e.clientY - pointerDownState.y);
          const duration = now - pointerDownState.time;
          const res = evaluateDoubleTap(
            displayTapTracker,
            e.clientX,
            e.clientY,
            now,
            moveDist,
            duration
          );
          displayTapTracker = res.next;
          if (res.triggered) {
            lastDoubleTapAt = now;
            callbacksRef.current.onCanvasDoubleTap?.();
          }
        }
        return;
      }
      if (wasMulti || !e.isPrimary || e.pointerId !== pointerDownState.pointerId) return;

      const moveDist = Math.hypot(e.clientX - pointerDownState.x, e.clientY - pointerDownState.y);
      const duration = performance.now() - pointerDownState.time;
      if (moveDist >= 10 || duration >= 600) return;

      if (modeRef.current !== 'builder' || isGizmoDragging) return;

      const { hitBlockId, placePos, placeRot } = resolveVoxelTarget(e.clientX, e.clientY);
      const isHitLocked = (() => {
        if (!hitBlockId || !layerLocksRef.current) return false;
        const inst = blockMap.get(hitBlockId);
        if (!inst) return false;
        return Boolean(layerLocksRef.current[classifyBlockLayer(inst.data.type)]);
      })();

      if (eraserModeRef.current) {
        if (hitBlockId && !isHitLocked) {
          callbacksRef.current.onDeleteBlock(hitBlockId);
        }
        return;
      }

      if (selectModeRef.current) {
        if (hitBlockId && !isHitLocked) {
          callbacksRef.current.onToggleSelectBlock(hitBlockId);
        } else if (!hitBlockId) {
          callbacksRef.current.onSelectAnchorBlock?.(null);
        }
        return;
      }

      if (rfxEditingActiveRef.current && hitBlockId && !isHitLocked) {
        const hitInst = blockMap.get(hitBlockId);
        if (hitInst && isRfxConfigurableType(hitInst.data.type)) {
          callbacksRef.current.onSelectAnchorBlock?.(hitBlockId);
          callbacksRef.current.onSelectFxBlock?.(hitBlockId);
          return;
        }
      }

      if (placePos) {
        callbacksRef.current.onPlaceBlock(
          placePos[0],
          placePos[1],
          placePos[2],
          placeRot[0],
          placeRot[1],
          placeRot[2]
        );
      } else if (hitBlockId && !isHitLocked) {
        callbacksRef.current.onSelectAnchorBlock?.(hitBlockId);
      }
    };

    let pendingHoverX = 0;
    let pendingHoverY = 0;
    let hoverRafId = 0;
    const flushHover = () => {
      hoverRafId = 0;
      if (
        isOrbiting ||
        activePointers.size > 0 ||
        multiTouchGesture ||
        performance.now() < wheelPauseUntil
      ) {
        ghost.group.visible = false;
        return;
      }
      updateHoverVisuals(pendingHoverX, pendingHoverY);
    };

    const onPointerMove = (e: PointerEvent) => {
      wakeDemandFnRef.current?.();
      if (
        isOrbiting ||
        e.pointerType === 'touch' ||
        activePointers.size > 0 ||
        multiTouchGesture ||
        performance.now() < wheelPauseUntil
      ) {
        ghost.group.visible = false;
        return;
      }
      pendingHoverX = e.clientX;
      pendingHoverY = e.clientY;
      if (!hoverRafId) {
        hoverRafId = window.requestAnimationFrame(flushHover);
      }
    };

    const onWheel = () => {
      wakeDemandFnRef.current?.();
      wheelPauseUntil = performance.now() + 180;
      ghost.group.visible = false;
    };

    const onDblClick = () => {
      wakeDemandFnRef.current?.();
      if (!displayPureRef.current) return;
      const now = performance.now();
      if (now - lastDoubleTapAt < 250) return;
      lastDoubleTapAt = now;
      displayTapTracker = { lastTime: 0, lastX: 0, lastY: 0 };
      callbacksRef.current.onCanvasDoubleTap?.();
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointercancel', onPointerCancel);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('dblclick', onDblClick);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    let contextLost = false;
    const onContextLost = (ev: Event) => {
      ev.preventDefault();
      contextLost = true;
      setWebglContextLost(true);
    };
    const onContextRestored = () => {
      contextLost = false;
      setWebglContextLost(false);
      startLoop();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    if (!isSoftwareGl) {
      try {
        renderer.compile(scene, camera);
      } catch {
        // Non-fatal; shaders will compile on demand
      }
    }

    const orientTimers: number[] = [];
    const handleResize = () => {
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || container.clientWidth || window.innerWidth));
      const h = Math.max(1, Math.round(rect.height || container.clientHeight || window.innerHeight));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      composer?.setSize(w, h);
      const bloomResFactor = 0.5 * deviceProfile.bloomResolutionScale;
      bloomPass?.resolution.set(
        Math.max(1, Math.floor(w * bloomResFactor)),
        Math.max(1, Math.floor(h * bloomResFactor))
      );
      wakeDemandFnRef.current?.();
    };
    const handleOrientationResize = () => {
      handleResize();
      orientTimers.push(window.setTimeout(handleResize, 60));
      orientTimers.push(window.setTimeout(handleResize, 260));
    };
    resizeFnRef.current = handleResize;
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleOrientationResize);
    document.addEventListener('fullscreenchange', handleOrientationResize);
    window.visualViewport?.addEventListener('resize', handleResize);

    let frameId = 0;
    let idleWakeTimerId = 0;
    let awakeUntilMs = performance.now() + deviceProfile.idleSleepDelayMs;
    let loopRunning = false;
    let disposed = false;
    const timer = new THREE.Timer();
    timer.connect(document);
    let showTime = 0;
    let cinemaWasActive = false;
    let cinemaTime = 0;
    let cinemaBlend = 0;
    const cinemaPosCurrent = new THREE.Vector3();
    const cinemaLookCurrent = new THREE.Vector3();
    const effectiveConsoleState: ConsoleState = { ...consoleRef.current };
    let lastSyncedCamSeq = consoleRef.current.camPresetSeq ?? 0;
    let lastDropSeq = consoleRef.current.heavyDropSeq ?? 0;
    let dropPunchTimer = 0;
    const shakeOffset = new THREE.Vector3();
    let shakeApplied = false;

    const laserModelTotals = new Map<string, number>();
    const laserModelCursor = new Map<string, number>();
    const _blinderTint = new THREE.Color();

    // Adaptive FPS guard: steps DPR / bloom / shadows / fog down on load and recovers when stable
    let prevPerfMs = performance.now();
    const adaptiveGfx = createAdaptiveQualityState();
    let pendingShadowSync = false;
    let lastReportedBpm = -1;
    let lastBpmReportMs = 0;

    const handleDemandWake = () => {
      awakeUntilMs = performance.now() + deviceProfile.idleSleepDelayMs;
      if (idleWakeTimerId) {
        window.clearTimeout(idleWakeTimerId);
        idleWakeTimerId = 0;
      }
      if (!loopRunning && !disposed && !pausedRef.current && !contextLost) {
        resumeLoopFnRef.current?.();
      }
    };
    wakeDemandFnRef.current = handleDemandWake;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as Partial<WebGL2RenderingContext> | null;
      if (!gl || typeof gl.fenceSync !== 'function' || typeof gl.SYNC_GPU_COMMANDS_COMPLETE !== 'number') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush?.();
      const poll = () => {
        if (disposed || contextLost) {
          gl.deleteSync?.(sync);
          return;
        }
        const state = gl.getSyncParameter?.(sync, gl.SYNC_STATUS!);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed || pausedRef.current || contextLost) {
        loopRunning = false;
        return;
      }
      loopRunning = true;

      const nowPerfMs = performance.now();
      const rawDeltaMs = nowPerfMs - prevPerfMs;
      if (
        !isSoftwareGl &&
        !pendingSnapshot &&
        shouldSkipFrameForTargetFps(rawDeltaMs, deviceProfile.targetFps)
      ) {
        frameId = requestAnimationFrame(tick);
        return;
      }
      prevPerfMs = nowPerfMs;
      const adaptiveStep = stepAdaptiveQualityState(adaptiveGfx, rawDeltaMs, {
        isSoftwareGl,
        canDowngradeDpr: activePixelRatio > 0.85 || adaptiveGfx.dprDowngraded,
      });
      if (adaptiveStep.dprChanged && !isSoftwareGl) {
        const gfxPresetNow = GRAPHICS_QUALITY_PRESETS[gfxQualityRef.current];
        const baseDpr = Math.min(
          window.devicePixelRatio || 1,
          gfxPresetNow.maxDpr,
          deviceProfile.pixelRatio
        );
        const nextDpr = adaptiveGfx.dprDowngraded
          ? Math.min(0.82, baseDpr * 0.72)
          : baseDpr;
        if (Math.abs(nextDpr - activePixelRatio) > 0.01) {
          activePixelRatio = nextDpr;
          renderer.setPixelRatio(activePixelRatio);
          composer?.setPixelRatio(activePixelRatio);
          handleResize();
        }
      }
      if (adaptiveStep.shadowsChanged) {
        pendingShadowSync = true;
      }

      timer.update();
      const delta = Math.min(0.05, timer.getDelta());
      const cState = liveConsolePropRef.current?.current ?? consoleRef.current;

      // Remove previous frame's bass shake offset before updating camera/OrbitControls so zero drift occurs
      if (shakeApplied) {
        camera.position.sub(shakeOffset);
        shakeApplied = false;
      }

      // Sync remote camera angle selection from Console -> Stage Display in real time
      const incomingCamSeq = cState.camPresetSeq ?? 0;
      if (incomingCamSeq !== lastSyncedCamSeq) {
        lastSyncedCamSeq = incomingCamSeq;
        if (
          !cState.cinemaOrbit &&
          cState.activeCamPreset &&
          CAMERA_PRESETS[cState.activeCamPreset]
        ) {
          const preset = CAMERA_PRESETS[cState.activeCamPreset];
          cameraGoalRef.current = {
            active: true,
            pos: preset.position,
            target: preset.target,
          };
        }
      }

      const effSens = cState.autoDjEnabled
        ? cState.autoDjSensitivity ?? cState.beatSensitivity
        : cState.beatSensitivity;
      audioEngineRef.current.setBeatSensitivity(effSens);
      const remoteAudioSnap = remoteAudioPropRef.current?.current;
      const audioMetrics =
        remoteAudioSnap && performance.now() - remoteAudioSnap.receivedAt < 400
          ? remoteAudioSnap.metrics
          : audioEngineRef.current.getMetrics(delta);
      callbacksRef.current.onAudioMetricsFrame(audioMetrics);

      if (cState.autoDjEnabled) {
        const bpmNow = audioMetrics.detectedBpm ?? 0;
        if (bpmNow !== lastReportedBpm && nowPerfMs - lastBpmReportMs >= 300) {
          lastReportedBpm = bpmNow;
          lastBpmReportMs = nowPerfMs;
          callbacksRef.current.onAutoDjBpmChange?.(bpmNow);
        }
        if (cState.autoDjDropMacrosEnabled !== false && audioMetrics.dropDetected) {
          callbacksRef.current.onAutoDjDrop?.();
        }
      }

      // Advance show clock by SPEED fader + live Auto-DJ beat/bass acceleration
      const autoDjSpeedMult = cState.autoDjEnabled
        ? 0.52 +
          audioMetrics.bass * 1.35 +
          audioMetrics.beatPulse * 1.4 +
          (audioMetrics.detectedBpm ? (audioMetrics.detectedBpm / 128) * 0.38 : 0)
        : 1.0;
      const baseSpeed = cState.autoDjEnabled
        ? Math.max(0.32, cState.movementSpeed * 2.2)
        : cState.movementSpeed * 2.2;
      showTime += delta * baseSpeed * autoDjSpeedMult;
      const elapsed = showTime;
      const wallNow = performance.now() * 0.001;

      // Live Calibration Beam Preview while editing RFX window
      const inFxPreview = Boolean(cState.calibrationPreview);
      const activeOutput = (cState.masterPower || inFxPreview) && !cState.momentaryBlackoutHold;
      Object.assign(effectiveConsoleState, cState);
      if (inFxPreview && !cState.masterPower) {
        effectiveConsoleState.masterPower = true;
        effectiveConsoleState.masterDimmer = Math.max(0.82, cState.masterDimmer);
        effectiveConsoleState.hazeDensity = Math.max(0.45, cState.hazeDensity);
        effectiveConsoleState.momentaryBlackoutHold = false;
        if (effectiveConsoleState.laserPattern === 'blackout') {
          effectiveConsoleState.laserPattern = 'fan';
        }
      }
      const fakeoutScale = cState.fakeoutHold ? 0.05 : 1.0;
      if (cState.fakeoutHold && effectiveConsoleState.masterDimmer > 0.01) {
        effectiveConsoleState.masterDimmer = Math.max(
          0.025,
          effectiveConsoleState.masterDimmer * 0.05
        );
      }

      // Dynamic Arena Floor Surface, Sky Atmosphere Mood & Daylight Studio vs Night Mode Sync
      const targetFloor: ArenaFloorId = cState.floorPreset ?? 'arena_marley';
      if (targetFloor !== appliedFloorPreset) {
        appliedFloorPreset = targetFloor;
        stageEnv.applyFloorPreset(targetFloor);
      }
      const targetSky: ArenaSkyMoodId = cState.skyMood ?? 'night';
      const activeSkyMood = getArenaSkyMood(targetSky);
      if (targetSky !== appliedSkyMood) {
        appliedSkyMood = targetSky;
        stageEnv.applySkyMood(targetSky);
      }
      stageEnv.setHasSurrounding(
        Boolean(cState.venueSurrounding && cState.venueSurrounding !== 'none')
      );

      const lightingCfg = resolveSceneLightingConfig({
        mode: modeRef.current,
        displayPureMode: Boolean(displayPureRef.current && !displayAllowBuilderRef.current),
        masterPower: cState.masterPower,
        workLightEnabled: workLightRef.current,
        hazeDensity: effectiveConsoleState.hazeDensity,
        floorPreset: targetFloor,
        skyMood: targetSky,
        builderFloorMode: cState.builderFloorMode ?? 'cad_grid',
      });

      if (
        appliedDaylightStudio !== lightingCfg.isDaylightStudio ||
        appliedTexturedFloorInStudio !== lightingCfg.useTexturedFloorInStudio
      ) {
        const studioChanged = appliedDaylightStudio !== lightingCfg.isDaylightStudio;
        appliedDaylightStudio = lightingCfg.isDaylightStudio;
        appliedTexturedFloorInStudio = lightingCfg.useTexturedFloorInStudio;
        stageEnv.setStudioDaylightMode(
          lightingCfg.isDaylightStudio,
          lightingCfg.useTexturedFloorInStudio
        );

        if (studioChanged) {
          const desiredTier = gfxQualityRef.current;
          const gfxPreset = GRAPHICS_QUALITY_PRESETS[desiredTier];
          const canShadow =
            !isSoftwareGl &&
            !adaptiveGfx.shadowsBypassed &&
            !deviceProfile.isMobile &&
            (lightingCfg.allowStudioShadows || gfxPreset.enableShadows);
          allowBlockShadows = canShadow;
          if (!isSoftwareGl && !deviceProfile.isMobile) {
            renderer.shadowMap.enabled = canShadow;
            renderer.shadowMap.type = THREE.PCFSoftShadowMap;
            stageShadowKey.castShadow = canShadow;
            stageShadowKey.shadow.mapSize.set(
              lightingCfg.isDaylightStudio ? Math.max(1024, gfxPreset.shadowMapSize) : gfxPreset.shadowMapSize,
              lightingCfg.isDaylightStudio ? Math.max(1024, gfxPreset.shadowMapSize) : gfxPreset.shadowMapSize
            );
            stageEnv.floorTarget.receiveShadow = canShadow;
            instancedBatcher.setShadowsEnabled(canShadow);
            applyShadowsToRoot(blocksGroup, canShadow);
          }
        }
      }

      const targetCadOutlines = cState.cadOutlinesEnabled ?? lightingCfg.isDaylightStudio;
      if (appliedCadOutlines !== targetCadOutlines) {
        appliedCadOutlines = targetCadOutlines;
        setGlobalCadOutlinesVisible(targetCadOutlines);
      }

      workHemi.color.setHex(lightingCfg.hemiSkyHex);
      workHemi.groundColor.setHex(lightingCfg.hemiGroundHex);
      workHemi.intensity = lightingCfg.isDaylightStudio ? lightingCfg.hemiIntensity : lightingCfg.isWorkLightActive ? lightingCfg.hemiIntensity : 0;

      workKey.color.setHex(lightingCfg.keyColorHex);
      workKey.intensity = lightingCfg.keyIntensity;

      studioFillLight.color.setHex(lightingCfg.fillColorHex);
      studioFillLight.intensity = lightingCfg.fillIntensity;

      stageShadowKey.color.setHex(lightingCfg.isDaylightStudio ? 0xfffcf5 : 0xdbeafe);
      stageShadowKey.intensity = lightingCfg.shadowKeyIntensity;

      scene.environmentIntensity = lightingCfg.environmentIntensity;
      renderer.toneMappingExposure = lightingCfg.isDaylightStudio ? 0.98 : 1.15;

      // Update Audience Laser Safety Horizon plane while RFX / Calibration Preview is open
      const showSafetyHorizon =
        modeRef.current === 'builder' &&
        Boolean(cState.calibrationPreview) &&
        Boolean(cState.laserSafetyEnabled);
      safetyHorizonGroup.visible = showSafetyHorizon;
      if (safetyHorizonGroup.visible) {
        safetyHorizonGroup.position.y = Math.max(0.5, Math.min(5.0, cState.laserSafetyHeight ?? 1.8));
      }

      if (scene.background instanceof THREE.Color) {
        scene.background.setHex(lightingCfg.bgHex);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.setHex(lightingCfg.fogHex);
        scene.fog.density = lightingCfg.fogDensity;
      }

      skyAmbientHemi.color.setHex(activeSkyMood.ambientSkyHex);
      skyAmbientHemi.groundColor.setHex(activeSkyMood.ambientGroundHex);
      // Smoothly interpolate ghost preview & placed block transforms (butter-smooth rotation & inclined snap glide)
      if (ghost.group.visible && ghostHasTarget) {
        const gAlpha = 1 - Math.exp(-24 * delta);
        ghost.group.position.lerp(_ghostTargetPos, gAlpha);
        ghost.group.quaternion.slerp(_ghostTargetQuat, gAlpha);
      }
      if (blockVisualTargets.size > 0) {
        const bAlpha = 1 - Math.exp(-20 * delta);
        for (const [bid, vt] of blockVisualTargets.entries()) {
          if (!vt.active) continue;
          const inst = blockMap.get(bid);
          if (!inst || (isGizmoDragging && attachedGizmoId === bid)) {
            vt.active = false;
            continue;
          }
          inst.root.position.lerp(vt.pos, bAlpha);
          inst.root.quaternion.slerp(vt.quat, bAlpha);
          if (
            inst.root.position.distanceToSquared(vt.pos) < 1e-6 &&
            1 - Math.abs(inst.root.quaternion.dot(vt.quat)) < 1e-6
          ) {
            inst.root.position.copy(vt.pos);
            inst.root.quaternion.copy(vt.quat);
            vt.active = false;
          }
        }
      }

      skyAmbientHemi.intensity = lightingCfg.isDaylightStudio ? 0 : lightingCfg.hemiIntensity;
      stageEnv.update(elapsed);

      const canCinemaOrbit = Boolean(cState.cinemaOrbit);
      const fpvActive = Boolean(cState.fpvDroneCam) && !canCinemaOrbit;

      if (canCinemaOrbit) {
        ghost.group.visible = false;
        if (fpvWasActive) fpvWasActive = false;
        if (!cinemaWasActive) {
          cinemaWasActive = true;
          cinemaTime = 0;
          cinemaBlend = 0;
          cinemaPosCurrent.copy(camera.position);
          cinemaLookCurrent.copy(controls.target);
          cameraGoalRef.current.active = false;
          controls.enabled = false;
        }

        cinemaTime += delta;
        cinemaBlend = Math.min(1, cinemaBlend + delta * 0.55);

        const anchors = stageAnchorsRef.current;
        _cinemaAnchorsTmp.stageCenter[0] = anchors.stageCenter[0];
        _cinemaAnchorsTmp.stageCenter[1] = anchors.stageCenter[1];
        _cinemaAnchorsTmp.stageCenter[2] = anchors.stageCenter[2];
        _cinemaAnchorsTmp.djFocus[0] = anchors.djFocus[0];
        _cinemaAnchorsTmp.djFocus[1] = anchors.djFocus[1];
        _cinemaAnchorsTmp.djFocus[2] = anchors.djFocus[2];

        evaluateCinemaPathPose(
          cState.cinemaPath,
          cinemaTime,
          _cinemaAnchorsTmp,
          _cinemaPoseOut
        );

        _camTargetPos.set(
          _cinemaPoseOut.pos[0],
          _cinemaPoseOut.pos[1],
          _cinemaPoseOut.pos[2]
        );
        _camTargetLook.set(
          _cinemaPoseOut.look[0],
          _cinemaPoseOut.look[1],
          _cinemaPoseOut.look[2]
        );

        // Exponential damping ramps smoothly from entry pose -> custom Cinema Path flight (zero OrbitControls fighting = zero jitter)
        const followLambda = THREE.MathUtils.lerp(
          1.6,
          _cinemaPoseOut.followLambda,
          cinemaBlend
        );
        cinemaPosCurrent.x = THREE.MathUtils.damp(cinemaPosCurrent.x, _camTargetPos.x, followLambda, delta);
        cinemaPosCurrent.y = THREE.MathUtils.damp(cinemaPosCurrent.y, _camTargetPos.y, followLambda, delta);
        cinemaPosCurrent.z = THREE.MathUtils.damp(cinemaPosCurrent.z, _camTargetPos.z, followLambda, delta);

        cinemaLookCurrent.x = THREE.MathUtils.damp(cinemaLookCurrent.x, _camTargetLook.x, followLambda, delta);
        cinemaLookCurrent.y = THREE.MathUtils.damp(cinemaLookCurrent.y, _camTargetLook.y, followLambda, delta);
        cinemaLookCurrent.z = THREE.MathUtils.damp(cinemaLookCurrent.z, _camTargetLook.z, followLambda, delta);

        camera.position.copy(cinemaPosCurrent);
        camera.lookAt(cinemaLookCurrent);
      } else if (fpvActive) {
        ghost.group.visible = false;
        if (!fpvWasActive) {
          fpvWasActive = true;
          cameraGoalRef.current.active = false;
          controls.enabled = false;
        }
        // Smooth cinematic FPV drone figure-8 swoop diving over the audience pit & stage wings
        const ft = elapsed * 0.48;
        const dx = Math.sin(ft) * 14.5;
        const dy = 5.4 + Math.sin(ft * 2.0) * 3.1 + Math.cos(ft * 0.7) * 1.1;
        const dz = 11.2 + Math.cos(ft * 2.0) * 5.8;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, dx, 2.8, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, dy, 2.8, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, dz, 2.8, delta);
        const lx = Math.sin(ft * 0.5) * 2.4;
        const ly = 2.6 + Math.sin(ft * 1.3) * 0.6;
        controls.target.set(lx, ly, -1.8);
        camera.lookAt(controls.target);
      } else {
        if (cinemaWasActive) {
          cinemaWasActive = false;
          controls.target.copy(cinemaLookCurrent);
          controls.enabled = true;
          controls.update();
        }
        if (fpvWasActive) {
          fpvWasActive = false;
          controls.enabled = true;
          controls.update();
        }

        // Live Broadcast Multi-Cam Auto-Cut Switcher
        if (cState.multiCamAuto) {
          autoCamTimer += delta;
          if (autoCamTimer >= 5.5) {
            autoCamTimer = 0;
            autoCamCurrent = selectNextAutoCamPreset(autoCamCurrent, 1);
            const preset = CAMERA_PRESETS[autoCamCurrent];
            if (preset) {
              cameraGoalRef.current = {
                active: true,
                pos: [...preset.position] as [number, number, number],
                target: [...preset.target] as [number, number, number],
              };
            }
          }
        } else {
          autoCamTimer = 0;
        }

        if (cameraGoalRef.current.active) {
          _camTargetPos.set(...cameraGoalRef.current.pos);
          _camTargetLook.set(...cameraGoalRef.current.target);

          camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, 5.5, delta);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, 5.5, delta);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, 5.5, delta);

          controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetLook.x, 5.5, delta);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetLook.y, 5.5, delta);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetLook.z, 5.5, delta);

          if (
            camera.position.distanceToSquared(_camTargetPos) < 0.004 &&
            controls.target.distanceToSquared(_camTargetLook) < 0.004
          ) {
            cameraGoalRef.current.active = false;
          }
        }

        controls.update();
      }

      // Subwoofer Bass Camera Shake & Heavy Drop Bass Punch
      const curDropSeq = cState.heavyDropSeq ?? 0;
      if (curDropSeq !== lastDropSeq) {
        lastDropSeq = curDropSeq;
        dropPunchTimer = 0.55;
      } else if (dropPunchTimer > 0) {
        dropPunchTimer = Math.max(0, dropPunchTimer - delta);
      }

      const bassShakeTrigger =
        Boolean(cState.bassShakeEnabled) &&
        activeOutput &&
        !cState.fakeoutHold &&
        (cState.laserOverdriveHold ||
          cState.cryoBurst ||
          cState.flamesBurst ||
          cState.flameCannonHold ||
          dropPunchTimer > 0);
      if (bassShakeTrigger) {
        const punchAmt = dropPunchTimer > 0 ? (dropPunchTimer / 0.55) * 0.17 : 0;
        const sustainAmt =
          (cState.laserOverdriveHold ? 0.05 : 0) +
          (cState.flamesBurst ? 0.06 : 0) +
          (cState.flameCannonHold ? 0.08 : 0) +
          (cState.cryoBurst ? 0.04 : 0);
        const shakeMag = Math.min(0.22, punchAmt + sustainAmt);
        shakeOffset.set(
          (Math.sin(wallNow * 53.0) * 0.75 + Math.cos(wallNow * 31.0) * 0.25) * shakeMag,
          (Math.sin(wallNow * 67.0) * 0.9 + Math.cos(wallNow * 41.0) * 0.3) * shakeMag,
          Math.cos(wallNow * 47.0) * 0.45 * shakeMag
        );
        camera.position.add(shakeOffset);
        shakeApplied = true;
      }

      const laserPalId = cState.laserColorPalette;
      const laserDualSplit = cState.laserDualSplit ?? cState.dualColorSplit;
      if (laserPalId) {
        if (laserPalId === 'rainbow') {
          const h1 = (elapsed * (0.14 * cState.rainbowSpeed)) % 1;
          const h2 = laserDualSplit ? (h1 + 0.45) % 1 : h1;
          _laserPrimary.setHSL(h1, 1.0, 0.54);
          _laserSecondary.setHSL(h2, 1.0, 0.54);
        } else {
          const bank = LASER_COLOR_BANKS[laserPalId] ?? LASER_COLOR_BANKS.cyber_cyan;
          _laserPrimary.set(bank.primary);
          _laserSecondary.set(laserDualSplit ? bank.secondary : bank.primary);
        }
      } else if (cState.colorPalette === 'rainbow') {
        const h1 = (elapsed * (0.14 * cState.rainbowSpeed)) % 1;
        const h2 = laserDualSplit ? (h1 + 0.45) % 1 : h1;
        _laserPrimary.setHSL(h1, 1.0, 0.54);
        _laserSecondary.setHSL(h2, 1.0, 0.54);
      } else if (cState.colorPalette === 'custom') {
        _laserPrimary.set(cState.customColor || '#00f0ff');
        if (laserDualSplit) {
          _laserSecondary.set(cState.secondaryCustomColor || '#ff1ead');
        } else {
          _laserSecondary.copy(_laserPrimary);
        }
      } else {
        const palette = COLOR_PALETTES[cState.colorPalette] ?? COLOR_PALETTES.cyan;
        _laserPrimary.set(palette.primary);
        _laserSecondary.set(laserDualSplit ? palette.secondary : palette.primary);
      }

      const lightPalId = cState.lightColorPalette ?? 'pure_white';
      if (lightPalId === 'color_chase') {
        const lh1 = (elapsed * (0.22 * (0.55 + cState.movementSpeed))) % 1;
        const lh2 = (lh1 + 0.38) % 1;
        _lightPrimary.setHSL(lh1, 0.95, 0.56);
        _lightSecondary.setHSL(lh2, 0.95, 0.56);
      } else {
        const lBank = LIGHT_COLOR_BANKS[lightPalId] ?? LIGHT_COLOR_BANKS.pure_white;
        _lightPrimary.set(lBank.primary);
        _lightSecondary.set(lBank.secondary);
      }

      const ledPalId = cState.ledColorPalette ?? 'original';
      if (ledPalId === 'rgb_spectrum') {
        const eh1 = (elapsed * 0.2) % 1;
        const eh2 = (eh1 + 0.42) % 1;
        _ledPrimary.setHSL(eh1, 0.95, 0.55);
        _ledSecondary.setHSL(eh2, 0.95, 0.55);
      } else {
        const ledBank = LED_COLOR_BANKS[ledPalId] ?? LED_COLOR_BANKS.original;
        _ledPrimary.set(ledBank.primary);
        _ledSecondary.set(ledBank.secondary);
      }

      laserModelTotals.clear();
      laserModelCursor.clear();
      let moverCount = 0;
      let blinderCount = 0;
      let pixelBarCount = 0;
      let hybridStrobeCount = 0;
      let kineticCount = 0;
      let hasMadrixController = false;
      let flameCount = 0;
      let flameSumX = 0;
      let flameSumY = 0;
      let flameSumZ = 0;
      let flameCannonCount = 0;
      let flameCannonSumX = 0;
      let flameCannonSumY = 0;
      let flameCannonSumZ = 0;
      let ledWallCount = 0;
      let ledWallSumX = 0;
      let ledWallSumY = 0;
      let ledWallSumZ = 0;
      for (const inst of blockMap.values()) {
        const t = inst.data.type;
        if (isProLaserType(t)) {
          laserModelTotals.set(t, (laserModelTotals.get(t) ?? 0) + 1);
        } else if (
          t === 'beam_mover' ||
          t === 'wash_mover' ||
          t === 'gyro_orb_mover' ||
          (isExpandedLightingFxType(t) && isExpandedMoverFixture(t))
        ) moverCount++;
        else if (t === 'blinder') blinderCount++;
        else if (isPixelBarType(t) || isExpandedLightingFxType(t)) pixelBarCount++;
        else if (isHybridStrobeType(t)) hybridStrobeCount++;
        else if (t === 'kinetic_winch' || t === 'kinetic_truss_tri') kineticCount++;
        else if (t === 'madrix_pixel_ctrl') hasMadrixController = true;
        else if (t === 'flame_jet') {
          flameCount++;
          flameSumX += inst.data.gx;
          flameSumY += inst.data.gy;
          flameSumZ += inst.data.gz;
        } else if (t === 'flame_cannon') {
          flameCannonCount++;
          flameCannonSumX += inst.data.gx;
          flameCannonSumY += inst.data.gy;
          flameCannonSumZ += inst.data.gz;
        } else if (isAnyLedWallType(t)) {
          ledWallCount++;
          ledWallSumX += inst.data.gx;
          ledWallSumY += inst.data.gy;
          ledWallSumZ += inst.data.gz;
        }
      }

      effectiveConsoleState.madrixActive = hasMadrixController;

      let mIdx = 0;
      let bIdx = 0;
      let pIdx = 0;
      let oIdx = 0;
      const ledTex = ledMediaRef.current.getTexture();
      const useLedMedia = ledCfgRef.current.useMedia;

      const pixelTotal = Math.max(1, pixelBarCount + hybridStrobeCount + kineticCount);

      const lightsActive =
        activeOutput &&
        ((cState.activeGroups.movingHeads &&
          (moverCount > 0 || pixelBarCount > 0 || hybridStrobeCount > 0 || kineticCount > 0)) ||
          (blinderCount > 0 && (cState.manualBlinderHold || cState.manualStrobeHold)));
      const ledActive = activeOutput && cState.activeGroups.ledWall && ledWallCount > 0;

      // Subtle 15% volumetric scatter tint for stage haze from active Stage Lights (rear LED wall stays un-tinted)
      _hazeScatterColor.copy(_smokeNeutralColor);
      if (lightsActive && effectiveConsoleState.masterDimmer > 0.01) {
        _hazeScatterColor.lerp(_lightPrimary, HAZE_SCATTER_FACTOR);
      }

      // Activate per-frame real-time 3D laser beam occlusion + surface hit-spot & bounce beam pools
      const occlusionEnabled = effectiveConsoleState.laserOcclusion !== false;
      beginLaserOcclusionFrame(occlusionEnabled, solidColliders, hitSpotPool, bounceBeamPool);

      const kineticWaveOn = Boolean(cState.kineticWaveActive) && activeOutput;
      const projMappingOn = Boolean(cState.projectionMapping) && activeOutput;

      for (const inst of blockMap.values()) {
        const t = inst.data.type;
        // Apply Builder Layer visibility smoothly
        if (layerVisRef.current) {
          const layerId = classifyBlockLayer(t);
          const vis = layerVisRef.current[layerId] !== false;
          if (inst.root.visible !== vis) inst.root.visible = vis;
          if (!vis) continue;
        } else if (!inst.root.visible) {
          inst.root.visible = true;
        }
        // Kinetic Winch Wave Height Automation on suspended/overhead fixtures
        if (
          kineticWaveOn &&
          (t === 'kinetic_winch' ||
            t === 'kinetic_truss_tri' ||
            t === 'kinetic_led_ring' ||
            t === 'laser_drone_pod' ||
            t === 'led_floating_cube' ||
            t === 'mirror_disco_ball' ||
            t === 'circular_halo_360' ||
            (inst.data.gy >= 3.2 && (t === 'truss_circle_ring' || t === 'truss_hex_pod' || t === 'truss_octa_ring')))
        ) {
          const dy = evaluateKineticWaveOffset(
            inst.data.gx,
            inst.data.gz,
            elapsed,
            effectiveConsoleState.movementSpeed,
            0.78,
            audioMetrics.bass
          );
          inst.root.position.y = Math.max(0.2, inst.data.gy + dy);
        } else if (kineticWaveWasActive) {
          inst.root.position.y = inst.data.gy;
        }
        if (isProLaserType(t)) {
          const cur = laserModelCursor.get(t) ?? 0;
          laserModelCursor.set(t, cur + 1);
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _laserPrimary,
            _laserSecondary,
            cur,
            laserModelTotals.get(t) ?? 1,
            ledTex,
            useLedMedia
          );
        } else if (
          t === 'beam_mover' ||
          t === 'wash_mover' ||
          t === 'gyro_orb_mover' ||
          (isExpandedLightingFxType(t) && isExpandedMoverFixture(t))
        ) {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _lightPrimary,
            _lightSecondary,
            mIdx++,
            moverCount,
            ledTex,
            useLedMedia
          );
        } else if (t === 'blinder') {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _lightPrimary,
            _lightSecondary,
            bIdx++,
            blinderCount,
            ledTex,
            useLedMedia
          );
        } else if (
          isPixelBarType(t) ||
          isHybridStrobeType(t) ||
          isExpandedLightingFxType(t) ||
          t === 'kinetic_winch' ||
          t === 'kinetic_truss_tri'
        ) {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _lightPrimary,
            _lightSecondary,
            pIdx++,
            pixelTotal,
            ledTex,
            useLedMedia
          );
        } else if (isAnyLedWallType(t)) {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _ledPrimary,
            _ledSecondary,
            oIdx++,
            ledWallCount || 1,
            ledTex,
            useLedMedia
          );
        } else if (t === 'dj_deck' || t === 'madrix_pixel_ctrl' || isControlSystemType(t)) {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _djNeutralPrimary,
            _djNeutralSecondary,
            oIdx++,
            1,
            ledTex,
            useLedMedia
          );
        } else if (t === 'haze_machine') {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _hazeScatterColor,
            _smokeNeutralColor,
            oIdx++,
            1,
            ledTex,
            useLedMedia
          );
        } else if (
          isStageScenicType(t) ||
          isExpandedStageDeckType(t) ||
          isRiggingHardwareType(t) ||
          isBonusProModel(t) ||
          t === 'aurora_cryo_gantry' ||
          t === 'plasma_spark_wheel'
        ) {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _lightPrimary,
            _lightSecondary,
            oIdx++,
            1,
            ledTex,
            useLedMedia
          );
        } else if (t === 'laser_bounce_mirror') {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _laserPrimary,
            _laserSecondary,
            oIdx++,
            1,
            ledTex,
            useLedMedia
          );
        } else {
          inst.update(
            elapsed,
            delta,
            effectiveConsoleState,
            audioMetrics,
            _smokeNeutralColor,
            _smokeNeutralColor,
            oIdx++,
            1,
            ledTex,
            useLedMedia
          );
        }

        // 3D Projection Mapping overlay onto major scenic monoliths
        if (isStageScenicType(t) && (projMappingOn || projectionMappingWasActive)) {
          inst.root.traverse((obj) => {
            if (!(obj as THREE.Mesh).isMesh) return;
            const mat = (obj as THREE.Mesh).material;
            if (!(mat instanceof THREE.MeshStandardMaterial)) return;
            if (projMappingOn) {
              if (!projMapOriginals.has(mat)) {
                projMapOriginals.set(mat, {
                  emissiveMap: mat.emissiveMap,
                  emissiveHex: mat.emissive.getHex(),
                  emissiveIntensity: mat.emissiveIntensity,
                });
              }
              if (ledTex && useLedMedia && mat.emissiveMap !== ledTex) {
                mat.emissiveMap = ledTex;
                mat.needsUpdate = true;
              }
              mat.emissive.copy(_ledPrimary).lerp(_ledSecondary, 0.5 + 0.5 * Math.sin(elapsed * 1.9 + inst.data.gx * 0.4));
              mat.emissiveIntensity = Math.max(0.42, (0.55 + audioMetrics.beatPulse * 0.55) * effectiveConsoleState.masterDimmer);
            } else {
              const orig = projMapOriginals.get(mat);
              if (orig) {
                if (mat.emissiveMap !== orig.emissiveMap) {
                  mat.emissiveMap = orig.emissiveMap;
                  mat.needsUpdate = true;
                }
                mat.emissive.setHex(orig.emissiveHex);
                mat.emissiveIntensity = orig.emissiveIntensity;
                projMapOriginals.delete(mat);
              }
            }
          });
        }
      }
      kineticWaveWasActive = kineticWaveOn;
      projectionMappingWasActive = projMappingOn;

      // Commit accumulated laser termination hit-spots & reflected bounce beams to GPU InstancedMeshes
      endLaserOcclusionFrame();

      // Update Batch-2 Pro Atmosphere FX (LED wristbands, waterfall pyro, streamers, balloons, venue shells, sunset cycle, gobos)
      const skyOverride = proAtmo.update(
        elapsed,
        delta,
        effectiveConsoleState,
        audioMetrics,
        lightsActive ? _lightPrimary : _laserPrimary,
        lightsActive ? _lightSecondary : _laserSecondary
      );
      if (skyOverride && !lightingCfg.isDaylightStudio) {
        if (scene.background instanceof THREE.Color) {
          scene.background.setHex(skyOverride.bgHex);
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.setHex(skyOverride.fogHex);
          scene.fog.density = 0.0018 + effectiveConsoleState.hazeDensity * 0.0045;
        }
        skyAmbientHemi.color.setHex(skyOverride.ambientSkyHex);
        skyAmbientHemi.groundColor.setHex(skyOverride.ambientGroundHex);
        skyAmbientHemi.intensity = Math.max(
          skyOverride.ambientIntensity,
          lightingCfg.isWorkLightActive ? 0.35 : 0.16
        );
      }

      // Spatial 3D Distance Audio attenuation (air absorption lowpass + proximity gain)
      if (cState.spatialAudioEnabled) {
        const dist = camera.position.length();
        const sp = computeSpatialAudioParams(dist);
        audioEngine.setSpatialParams(sp.lowpassHz, sp.gainMul);
      } else {
        audioEngine.setSpatialParams(20000, 1);
      }

      // Strict color isolation: crowd wash/rim derives ONLY from Stage Lights or LED Wall (never Laser Color)
      if (lightsActive) {
        _crowdPrimary.copy(_lightPrimary);
        _crowdSecondary.copy(_lightSecondary);
      } else if (ledActive) {
        if ((ledPalId === 'original' || Boolean(ledTex?.userData?.isLiveVjStream)) && useLedMedia) {
          _crowdPrimary.copy(_smokeNeutralColor);
          _crowdSecondary.copy(_smokeNeutralColor);
        } else {
          _crowdPrimary.copy(_ledPrimary);
          _crowdSecondary.copy(_ledSecondary);
        }
      } else {
        _crowdPrimary.copy(_smokeNeutralColor);
        _crowdSecondary.copy(_smokeNeutralColor);
      }

      instancedBatcher.updateCrowd(
        wallNow,
        effectiveConsoleState,
        _crowdPrimary,
        _crowdSecondary,
        audioMetrics.bass,
        audioMetrics.beatPulse
      );
      updateSharedHardwareLeds(effectiveConsoleState);

      const fxRes = arenaFx.update({
        delta,
        wallNow,
        viewportHeight: renderer.domElement.height || window.innerHeight * activePixelRatio,
        consoleState: effectiveConsoleState,
        fakeoutScale,
        stageLightColor: _lightPrimary,
        stageLightsActive: lightsActive,
      });

      if (scene.fog instanceof THREE.FogExp2 && !lightingCfg.isDaylightStudio && !skyOverride) {
        scene.fog.color.setHex(lightingCfg.fogHex);
        scene.fog.density =
          activeSkyMood.fogBaseDensity * 0.45 +
          effectiveConsoleState.hazeDensity * 0.0045 +
          fxRes.smokeDensityBoost * 0.45;
      }

      // Dynamic LED & Stage Light Bounce on overhead metallic trusses & crowd (low subtle intensity)
      if (activeOutput && effectiveConsoleState.masterDimmer > 0.01 && (lightsActive || ledActive)) {
        const bounceStrobeGate = cState.manualStrobeHold ? (Math.sin(wallNow * 44) > 0 ? 1.35 : 0.06) : 1.0;
        const ledHasTint =
          ledActive &&
          !((ledPalId === 'original' || Boolean(ledTex?.userData?.isLiveVjStream)) && useLedMedia);
        if (lightsActive && ledHasTint) {
          _bounceColor.copy(_ledPrimary).lerp(_lightPrimary, 0.55);
        } else if (lightsActive) {
          _bounceColor.copy(_lightPrimary);
        } else if (ledHasTint) {
          _bounceColor.copy(_ledPrimary);
        } else {
          _bounceColor.setHex(0x7cc4fa);
        }

        const bounceStrength = (ledActive ? 0.45 : 0) + (lightsActive ? 0.55 : 0);
        stageBounceHemi.color.copy(_bounceColor);
        stageBounceHemi.groundColor.setHex(0x04060a);
        stageBounceHemi.intensity =
          (0.11 + 0.14 * bounceStrength) *
          effectiveConsoleState.masterDimmer *
          bounceStrobeGate *
          fakeoutScale;

        focalTrussBounce.color.copy(_bounceColor);
        focalTrussBounce.position.set(
          ledWallCount > 0 ? ledWallSumX / ledWallCount : 0,
          6.2,
          ledWallCount > 0 ? ledWallSumZ / ledWallCount + 2.8 : -1.4
        );
        focalTrussBounce.intensity =
          (1.15 + 1.35 * bounceStrength) *
          effectiveConsoleState.masterDimmer *
          bounceStrobeGate *
          fakeoutScale;
      } else {
        stageBounceHemi.intensity = 0;
        focalTrussBounce.intensity = 0;
      }

      // Stage-to-crowd rim/wash spill + Warm Stage Flame Thrower point illumination
      if (activeOutput && effectiveConsoleState.masterDimmer > 0.01) {
        const strobeGate = cState.manualStrobeHold ? (Math.sin(wallNow * 44) > 0 ? 1.4 : 0.05) : 1.0;
        const ledSpill = ledActive ? 2.4 : 0.0;
        const moverSpill =
          cState.activeGroups.movingHeads &&
          (moverCount > 0 || pixelBarCount > 0 || hybridStrobeCount > 0 || kineticCount > 0)
            ? 2.8
            : 0.0;

        const hasBlinderWash =
          cState.manualBlinderHold ||
          ((blinderCount > 0 || hybridStrobeCount > 0) && cState.manualStrobeHold);
        const blinderIntensity = hasBlinderWash
          ? 22.0 * effectiveConsoleState.masterDimmer * strobeGate * fakeoutScale
          : blinderCount > 0
          ? 2.8 * effectiveConsoleState.masterDimmer * fakeoutScale
          : 0;
        const baseCrowdWash =
          (ledSpill + moverSpill) * effectiveConsoleState.masterDimmer * strobeGate * fakeoutScale;

        crowdStageWash.color.copy(_crowdPrimary);
        if (blinderIntensity > 0.01) {
          _blinderTint.copy(_lightPrimary);
          const blend = blinderIntensity / (baseCrowdWash + blinderIntensity);
          crowdStageWash.color.lerp(_blinderTint, blend);
        }
        crowdStageWash.position.set(cState.moverPanOffset * 4.5, 4.4, 1.8);
        crowdStageWash.intensity = baseCrowdWash + blinderIntensity;

        const flameJetActive = !deviceProfile.reducedPointLights && cState.flamesBurst && flameCount > 0;
        const cannonGlowActive = !deviceProfile.reducedPointLights && fxRes.flameCannonGlow > 0.02;
        if (flameJetActive || cannonGlowActive) {
          const flameFlicker =
            0.84 + 0.22 * Math.sin(wallNow * 34.0) + 0.1 * Math.cos(wallNow * 51.0);
          if (cannonGlowActive && flameCannonCount > 0) {
            flameWashLight.position.set(
              flameCannonSumX / flameCannonCount,
              flameCannonSumY / flameCannonCount + 3.2,
              flameCannonSumZ / flameCannonCount + 0.8
            );
          } else if (flameJetActive) {
            flameWashLight.position.set(
              flameSumX / flameCount,
              flameSumY / flameCount + 2.8,
              flameSumZ / flameCount + 0.8
            );
          } else {
            flameWashLight.position.set(0, 4.2, 0.8);
          }
          const cannonInt = fxRes.flameCannonGlow * 38.0;
          const jetInt = flameJetActive ? Math.min(34, 14 + flameCount * 2.4) : 0;
          flameWashLight.intensity =
            Math.max(jetInt, cannonInt) *
            effectiveConsoleState.masterDimmer *
            flameFlicker *
            fakeoutScale;
        } else {
          flameWashLight.intensity = 0;
        }
        if (ledActive && !deviceProfile.reducedPointLights) {
          if ((ledPalId === 'original' || Boolean(ledTex?.userData?.isLiveVjStream)) && useLedMedia) {
            ledWallBounce.color.copy(_smokeNeutralColor);
          } else {
            ledWallBounce.color.copy(_ledPrimary);
          }
          ledWallBounce.position.set(
            ledWallSumX / ledWallCount,
            Math.max(1.8, ledWallSumY / ledWallCount),
            ledWallSumZ / ledWallCount + 1.8
          );
          ledWallBounce.intensity =
            (3.2 + cState.ledBrightness * 2.4) *
            effectiveConsoleState.masterDimmer *
            strobeGate *
            fakeoutScale;
        } else {
          ledWallBounce.intensity = 0;
        }
      } else {
        crowdStageWash.intensity = 0;
        flameWashLight.intensity = 0;
        ledWallBounce.intensity = 0;
      }

      const inBuilderMode =
        modeRef.current === 'builder' &&
        (!displayPureRef.current || displayAllowBuilderRef.current);
      const useBloom =
        !adaptiveGfx.bloomBypassed &&
        !inBuilderMode &&
        !isSoftwareGl &&
        deviceProfile.enableComposer &&
        composer !== null &&
        bloomPass !== null &&
        activeOutput &&
        effectiveConsoleState.masterDimmer > 0.01 &&
        (cState.bloomStrength > 0.02 ||
          cState.manualStrobeHold ||
          cState.manualBlinderHold ||
          cState.laserOverdriveHold ||
          cState.flamesBurst ||
          cState.flameCannonHold ||
          fxRes.flameCannonGlow > 0.02 ||
          fxRes.fireworkFlashBoost > 0.01);

      // Apply Graphics Quality tier adjustments clamped by hardware device profile (DPR, shadows, volumetric ground fog)
      const desiredTier = gfxQualityRef.current;
      const gfxPreset = GRAPHICS_QUALITY_PRESETS[desiredTier];
      const tierChanged = appliedGfxTier !== desiredTier;
      if (tierChanged || pendingShadowSync) {
        if (tierChanged) {
          appliedGfxTier = desiredTier;
          adaptiveGfx.dprDowngraded = false;
          adaptiveGfx.bloomBypassed = false;
          adaptiveGfx.shadowsBypassed = false;
          adaptiveGfx.fogBypassed = false;
          adaptiveGfx.slowStreak = 0;
          adaptiveGfx.fastStreak = 0;
        }
        pendingShadowSync = false;
        if (!isSoftwareGl) {
          if (tierChanged) {
            const nextDpr = Math.min(
              window.devicePixelRatio || 1,
              gfxPreset.maxDpr,
              deviceProfile.pixelRatio
            );
            activePixelRatio = nextDpr;
            renderer.setPixelRatio(nextDpr);
            composer?.setPixelRatio(nextDpr);
          }
          const allowShadows =
            !adaptiveGfx.shadowsBypassed &&
            !deviceProfile.isMobile &&
            (lightingCfg.allowStudioShadows || gfxPreset.enableShadows);
          allowBlockShadows = allowShadows;
          renderer.shadowMap.enabled = allowShadows;
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
          stageShadowKey.castShadow = allowShadows;
          stageShadowKey.shadow.mapSize.set(
            lightingCfg.isDaylightStudio ? Math.max(1024, gfxPreset.shadowMapSize) : gfxPreset.shadowMapSize,
            lightingCfg.isDaylightStudio ? Math.max(1024, gfxPreset.shadowMapSize) : gfxPreset.shadowMapSize
          );
          stageEnv.floorTarget.receiveShadow = allowShadows;
          instancedBatcher.setShadowsEnabled(allowShadows);
          applyShadowsToRoot(blocksGroup, allowShadows);
        }
      }

      // Update soft drifting volumetric ground fog tinted by primary / secondary stage lights
      const showLive = cState.masterPower && !cState.momentaryBlackoutHold;
      if (
        !adaptiveGfx.fogBypassed &&
        !deviceProfile.isMobile &&
        gfxPreset.enableGroundFog &&
        cState.hazeDensity > 0.05 &&
        showLive
      ) {
        const hazeAmt = cState.hazeDensity * cState.masterDimmer * gfxPreset.groundFogOpacity;
        groundFogMeshA.visible = true;
        groundFogMeshB.visible = true;
        groundFogMeshA.position.x = Math.sin(elapsed * 0.22) * 3.8;
        groundFogMeshA.position.z = 4.5 + Math.cos(elapsed * 0.17) * 2.1;
        groundFogMatA.color.copy(_lightPrimary);
        groundFogMatA.opacity = Math.min(0.42, hazeAmt * (0.65 + audioMetrics.bass * 0.55));
        groundFogMeshB.position.x = Math.cos(elapsed * 0.19) * -4.2;
        groundFogMeshB.position.z = 7.5 + Math.sin(elapsed * 0.15) * 2.4;
        groundFogMatB.color.copy(_laserPrimary);
        groundFogMatB.opacity = Math.min(0.36, hazeAmt * 0.85 * (0.6 + audioMetrics.energy * 0.5));
      } else {
        groundFogMeshA.visible = false;
        groundFogMeshB.visible = false;
      }

      // Sync optional floating transparent Artist PNG/SVG Logo crest
      if (syncedLogoVersion !== customLogoVersionRef.current) {
        syncedLogoVersion = customLogoVersionRef.current;
        const logoAsset = getCustomLogoAsset();
        if (logoAsset) {
          logoPlaneMat.map = logoAsset.texture;
          logoPlaneMat.needsUpdate = true;
          const h = 3.0;
          const w = Math.max(2.2, Math.min(12.5, h * logoAsset.aspect));
          stageLogoMesh.scale.set(w / 7.2, h / 2.8, 1);
          stageLogoMesh.visible = true;
        } else {
          logoPlaneMat.map = null;
          stageLogoMesh.visible = false;
        }
      }
      if (stageLogoMesh.visible) {
        const logoPulse = showLive ? 1 + audioMetrics.beatPulse * 0.045 : 1;
        logoPlaneMat.opacity = showLive ? Math.min(1, 0.72 + cState.ledBrightness * 0.28) : 0.45;
        stageLogoMesh.position.y = 10.6 + Math.sin(elapsed * 1.1) * 0.12 * logoPulse;
      }

      // Attach / detach 3D Transform Gizmo for single-selected fixture in Builder Select Mode
      if (appliedGizmoMode !== gizmoModeRef.current) {
        appliedGizmoMode = gizmoModeRef.current;
        transformControls.setMode(appliedGizmoMode);
      }
      const shouldShowGizmo =
        gizmoEnabledRef.current &&
        modeRef.current === 'builder' &&
        selectModeRef.current &&
        selectedBlockIdsRef.current.length === 1;
      const targetGizmoId = shouldShowGizmo ? selectedBlockIdsRef.current[0] : null;
      if (targetGizmoId !== attachedGizmoId) {
        const targetInst = targetGizmoId ? blockMap.get(targetGizmoId) : undefined;
        const targetLocked =
          targetInst && layerLocksRef.current
            ? Boolean(layerLocksRef.current[classifyBlockLayer(targetInst.data.type)])
            : false;
        if (targetInst && targetInst.root.visible && !targetLocked) {
          transformControls.attach(targetInst.root);
          transformHelper.visible = true;
          attachedGizmoId = targetGizmoId;
        } else {
          transformControls.detach();
          transformHelper.visible = false;
          attachedGizmoId = null;
        }
      }

      if (bloomPass && useBloom) {
        const strobeGate = cState.manualStrobeHold ? (Math.sin(wallNow * 44) > 0 ? 0.22 : 0) : 0;
        const blinderBoost = cState.manualBlinderHold ? 0.24 : 0;
        const overdriveBoost = cState.laserOverdriveHold ? 0.22 : 0;
        const flameBloom =
          cState.flamesBurst || cState.flameCannonHold
            ? 0.16
            : fxRes.flameCannonGlow * 0.14;
        bloomPass.strength =
          (cState.bloomStrength +
            strobeGate +
            blinderBoost +
            overdriveBoost +
            flameBloom +
            fxRes.fireworkFlashBoost) *
          gfxPreset.bloomScale *
          fakeoutScale;
      }

      if (isSoftwareGl || !composer) {
        renderer.render(scene, camera);
      } else if (useBloom) {
        composer.render();
      } else {
        renderer.render(scene, camera);
      }

      // Project active Builder block 3D position -> 2D floating (RFX) & +*| action bar
      syncAnchorOverlay();

      // Handle queued HUD-free HD / 4K PNG snapshot immediately after render
      if (pendingSnapshot) {
        const req = pendingSnapshot;
        pendingSnapshot = null;
        const prevHelperVis = transformHelper.visible;
        transformHelper.visible = false;
        try {
          if (req.scale === 2 && !isSoftwareGl) {
            const origPr = renderer.getPixelRatio();
            const hiPr = Math.min(3, Math.max(origPr * 1.8, 2.2));
            renderer.setPixelRatio(hiPr);
            composer?.setPixelRatio(hiPr);
            if (composer && useBloom) composer.render();
            else renderer.render(scene, camera);
            const dataUrl = renderer.domElement.toDataURL('image/png');
            renderer.setPixelRatio(origPr);
            composer?.setPixelRatio(origPr);
            req.resolve(dataUrl);
          } else {
            if (prevHelperVis) {
              if (!isSoftwareGl && composer && useBloom) composer.render();
              else renderer.render(scene, camera);
            }
            req.resolve(renderer.domElement.toDataURL('image/png'));
          }
        } catch {
          req.resolve(null);
        } finally {
          transformHelper.visible = prevHelperVis;
        }
      }

      const keepLoopAwakeNow = shouldKeepLoopAwake({
        activeOutput,
        cinemaOrbit: canCinemaOrbit || fpvActive || Boolean(cState.multiCamAuto),
        cameraGoalActive: cameraGoalRef.current.active,
        isOrbiting,
        activePointerCount: activePointers.size,
        hasActiveFx:
          fxRes.flameCannonGlow > 0.01 ||
          fxRes.fireworkFlashBoost > 0.01 ||
          Boolean(
            cState.manualStrobeHold ||
              cState.manualBlinderHold ||
              cState.laserOverdriveHold ||
              cState.cryoBurst ||
              cState.flamesBurst ||
              cState.flameCannonHold ||
              cState.sparksBurst ||
              cState.kineticWaveActive ||
              cState.autoDjEnabled
          ),
        dropPunchTimer,
        audioPlaying: audioEngineRef.current.getIsPlaying?.() ?? false,
        ledVideoPlaying: Boolean(ledTex?.userData?.isLiveVjStream && useLedMedia),
        nowMs: nowPerfMs,
        awakeUntilMs,
      });

      if (isSoftwareGl) {
        afterDraw(tick);
      } else if (!keepLoopAwakeNow && !pendingSnapshot) {
        loopRunning = false;
        idleWakeTimerId = window.setTimeout(() => {
          idleWakeTimerId = 0;
          if (!disposed && !pausedRef.current && !contextLost && !loopRunning) {
            startLoop();
          }
        }, deviceProfile.idleWakeIntervalMs);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    const startLoop = () => {
      if (disposed || loopRunning || pausedRef.current) return;
      timer.update();
      timer.getDelta();
      prevPerfMs = performance.now();
      if (isSoftwareGl) {
        tick();
      } else {
        loopRunning = true;
        frameId = requestAnimationFrame(tick);
      }
    };
    resumeLoopFnRef.current = startLoop;
    startLoop();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(hoverRafId);
      clearTimeout(frameId);
      timer.dispose();
      if (idleWakeTimerId) {
        clearTimeout(idleWakeTimerId);
      }
      wakeDemandFnRef.current = null;
      unrotBoxCache.clear();
      for (const tid of orientTimers) window.clearTimeout(tid);
      resizeObserver.disconnect();
      resizeFnRef.current = null;
      syncVisualsFnRef.current = null;
      syncAnchorOverlayFnRef.current = null;
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleOrientationResize);
      document.removeEventListener('fullscreenchange', handleOrientationResize);
      window.visualViewport?.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointercancel', onPointerCancel);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('dblclick', onDblClick);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      for (const inst of blockMap.values()) inst.dispose();
      blockMap.clear();
      hitBoxesCache.length = 0;
      instancedBatcher.dispose();
      arenaFx.dispose();
      hitSpotPool.dispose();
      bounceBeamPool.dispose();
      proAtmo.dispose();
      solidColliders.length = 0;
      ghost.dispose();
      stageEnv.dispose();
      safetyPlaneGeo.dispose();
      safetyPlaneMat.dispose();
      safetyGrid.geometry.dispose();
      for (const m of safetyGridMats) m.dispose();
      safetyEdgeGeo.dispose();
      safetyEdgeMat.dispose();
      glowTexture.dispose();
      groundFogTex.dispose();
      groundFogGeo.dispose();
      groundFogMatA.dispose();
      groundFogMatB.dispose();
      logoPlaneGeo.dispose();
      logoPlaneMat.dispose();
      transformControls.detach();
      transformControls.dispose();
      if (canvasHandlePropRef.current?.current === canvasHandle) {
        canvasHandlePropRef.current.current = null;
      }
      envRT?.dispose();
      controls.dispose();
      composer?.dispose();
      releaseWebGLRenderer(renderer);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [canvasMountEpoch]);

  const recoveryCopy = WEBGL_RECOVERY_COPY[language] ?? WEBGL_RECOVERY_COPY.en;

  return (
    <div
      ref={mountRef}
      data-app-mode={mode}
      data-builder-floor-mode={consoleState.builderFloorMode ?? 'cad_grid'}
      data-floor-preset={consoleState.floorPreset ?? 'arena_marley'}
      className={
        displayPureMode
          ? 'fixed inset-0 w-screen h-dvh bg-[#030305] touch-none overflow-hidden'
          : 'w-full h-full relative bg-[#030305] touch-none'
      }
      aria-label="3D Concert Production Stage Viewport"
    >
      {(webglError || webglContextLost) && (
        <div
          dir={language === 'ar' ? 'rtl' : 'ltr'}
          className="absolute inset-0 z-20 flex items-center justify-center p-6 bg-black/90 text-center"
        >
          <div className="max-w-sm w-full rounded-xl bg-[#0d1018] border border-cyan-400/35 p-5 space-y-3 shadow-2xl">
            <p className="font-display text-sm font-bold text-white">
              {webglContextLost ? recoveryCopy.lostTitle : recoveryCopy.unavailableTitle}
            </p>
            <p className="text-xs text-slate-300 leading-relaxed break-words [overflow-wrap:anywhere]">
              {webglContextLost || webglError === '__WEBGL_CONTEXT_NULL__'
                ? recoveryCopy.lostDesc
                : webglError}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  disposeCatalogThumbnailsContext();
                  webglAutoRetryRef.current = 0;
                  setWebglContextLost(false);
                  setWebglError(null);
                  setCanvasMountEpoch((prev) => prev + 1);
                }}
                className="px-4 py-2 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold cursor-pointer"
              >
                {recoveryCopy.rebuildBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (typeof window !== 'undefined') window.location.reload();
                }}
                className="px-4 py-2 rounded-lg border border-white/20 text-slate-200 hover:bg-white/10 text-xs font-semibold cursor-pointer"
              >
                {recoveryCopy.reloadBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
