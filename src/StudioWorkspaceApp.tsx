import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Euler, Quaternion, Vector3 } from 'three';
import { Flame, Home, Plus, Sparkles, X } from 'lucide-react';
import { AmbientBuilderAudio } from './audio/AmbientBuilderAudio';
import { AudioEngine } from './audio/AudioEngine';
import { CrowdAudioEngine } from './audio/CrowdAudioEngine';
import {
  clampAmbientVolume,
  clampCrowdVolume,
  loadAppAudioSettings,
  saveAppAudioSettings,
  shouldAmbientPlay,
  type AppAudioSettings,
} from './audio/appAudioSettings';
import {
  playBuilderWelcomeVoice,
  wasBuilderVoiceRecentlySpoken,
} from './audio/welcomeAudio';
import { AnnouncementBanner } from './components/AnnouncementBanner';
import type { AppSettingsTab } from './components/AppSettingsDrawer';
import { BuilderOverlay, type CatalogFocusRequest } from './components/BuilderOverlay';
import { CameraBar } from './components/CameraBar';
import { ChunkLoadBoundary } from './components/ChunkLoadBoundary';
import { ClientPreviewOverlay } from './components/ClientPreviewOverlay';
import { CueProgrammerModal } from './components/CueProgrammerModal';
import { FloatingPieceActions } from './components/FloatingPieceActions';
import { IntroSplashScreen } from './components/IntroSplashScreen';
import { LiveConsoleDeck } from './components/LiveConsoleDeck';
import type { ProjectModalTab } from './components/ProjectManagerModal';
import { RemoteDisplayCursorOverlay } from './components/RemoteDisplayCursorOverlay';
import { RfxPieceWindow } from './components/RfxPieceWindow';
import { TopBar } from './components/TopBar';
import { lazyWithRetry } from './utils/lazyWithRetry';
import {
  findNewestAddedBlockId,
  resolveRemoteControllerTargetBlockId,
} from './utils/remoteTrackpadMath';
import { useI18n } from './i18n/I18nContext';
import { useDmxBridge } from './hooks/useDmxBridge';
import { useShowRecorder } from './hooks/useShowRecorder';
import { useWakeLock } from './hooks/useWakeLock';
import { useWebMidiController } from './hooks/useWebMidiController';
import {
  normalizeAppTheme,
  type AppThemeId,
} from './theme/appTheme';
import { decodeStageShareHash, encodeStageShareHash } from './utils/stageShare';
import { LedMediaManager } from './stage/LedMediaManager';
import {
  DUAL_MEDIA_CHUNK_BYTES,
  computeMediaChunkCount,
  formatMediaFileSize,
  inferVideoMimeType,
} from './utils/ledMediaHelpers';
import {
  StageCanvas,
  type RemoteCursorHoverInfo,
  type StageCanvasHandle,
} from './stage/StageCanvas';
import {
  clearCustomLogoAsset,
  importCustomGlbFile,
  importCustomLogoFile,
  listCustomGlbAssets,
  type CustomGlbAsset,
} from './stage/customAssets';
import {
  classifyBlockLayer,
  computeMirroredPlacement,
  createDefaultLayerLocks,
  createDefaultLayerVisibility,
  interpolateConsoleCrossfade,
  loadStoredGraphicsQuality,
  normalizeGraphicsQuality,
  saveStoredGraphicsQuality,
  type BuilderLayerId,
  type GraphicsQualityTier,
  type LayerFlags,
} from './utils/builderProTools';
import {
  MAX_SHOW_DURATION_SEC,
  evaluateTimecodeFrameAtTime,
  extractWaveformPeaksFromChannel,
  findTriggeredCuesInStep,
  getCueZoneKey,
  isTrackActiveInShow,
  isZoneMutedInShow,
  loadStoredTimecodeShow,
  saveStoredTimecodeShow,
  type TimecodeShow,
  type TimelineCue,
} from './utils/timecodeEngine';
import {
  createDefaultCinemaPath,
  normalizeCinemaPath,
  type CinemaPathConfig,
} from './stage/cinemaPath';
import {
  buildCustomStageSetExportPayload,
  buildStageTemplateExportPayload,
  deleteCustomStageSet,
  exportStageSetJsonFile,
  instantiateCustomStageSet,
  instantiateStageTemplate,
  loadCustomStageSets,
  parseAndValidateStageSetJson,
  upsertCustomStageSet,
  type CustomStageSet,
  type StageTemplateId,
} from './stage/stageTemplates';
import {
  CUES_STORAGE_KEY,
  applyCueToConsolePatch,
  captureCueSnapshot,
  loadSavedCues,
} from './stage/calibration';
import { computeBackstageMortarPositions } from './stage/catalogBrowser';
import {
  computeRepeatedBlockPlacements,
  type RepeatDirection,
} from './stage/builderArrayTools';
import {
  countFireworkLaunchers,
  findMirroredBlockIds,
  isRfxConfigurableType,
} from './stage/fxSetupHelpers';
import { getBlockDimensions } from './stage/fixtureBuilders';
import {
  createProjectId,
  deleteSavedProjectAsync,
  exportProjectJsonFile,
  getStoredActiveProjectId,
  hydrateSavedProjectsFromIndexedDb,
  loadSavedProjects,
  normalizeSavedProject,
  parseImportedProjectJson,
  setStoredActiveProjectId,
  upsertSavedProjectAsync,
} from './utils/projectStorage';
import {
  enterLiveScreenMode,
  exitLiveScreenMode,
  shouldShowStandaloneLiveMode,
} from './utils/liveScreenMode';
import {
  DualScreenPeerManager,
  type DualConnectionStatus,
  type DualScreenRole,
  type DualSyncMessage,
} from './sync/DualScreenPeer';
import { VjStreamPeerManager } from './sync/VjStreamPeer';
import {
  CATALOG_ITEMS,
  CONTROL_HUB_PRESETS,
  GRID_HALF_EXTENT,
  getPitchFlipAngles,
  isControlSystemType,
  isCrowdBlockType,
  normalizeAppMode,
  type AppMode,
  type AudioMetrics,
  type AudioStatus,
  type BlockType,
  type CameraPresetId,
  type ConsoleState,
  type ControlSystemId,
  type ControllerSoundOutput,
  type CueSnapshot,
  type FixtureCalibration,
  type LaserGroupOverride,
  type LedMediaState,
  type LedWallConfig,
  type PieceFxConfig,
  type PitchFlipMode,
  type SavedStageProject,
  type StageBlockConfig,
  type VjStreamStatus,
  type TrussConfig,
  type VoxelBlock,
} from './types/stage';

const StageSetsModal = lazyWithRetry(
  () => import('./components/StageSetsModal').then((m) => ({ default: m.StageSetsModal })),
  'stage-sets-modal'
);
const EquipmentCatalogBookModal = lazyWithRetry(
  () =>
    import('./components/EquipmentCatalogBookModal').then((m) => ({
      default: m.EquipmentCatalogBookModal,
    })),
  'catalog-book-modal'
);
const TimecodeTimelineModal = lazyWithRetry(
  () =>
    import('./components/TimecodeTimelineModal').then((m) => ({
      default: m.TimecodeTimelineModal,
    })),
  'timecode-timeline-modal'
);
const StagePlotModal = lazyWithRetry(
  () => import('./components/StagePlotModal').then((m) => ({ default: m.StagePlotModal })),
  'stage-plot-modal'
);
const MidiMapperModal = lazyWithRetry(
  () => import('./components/MidiMapperModal').then((m) => ({ default: m.MidiMapperModal })),
  'midi-mapper-modal'
);
const ShowRecorderModal = lazyWithRetry(
  () => import('./components/ShowRecorderModal').then((m) => ({ default: m.ShowRecorderModal })),
  'show-recorder-modal'
);
const AppSettingsDrawer = lazyWithRetry(
  () => import('./components/AppSettingsDrawer').then((m) => ({ default: m.AppSettingsDrawer })),
  'app-settings-drawer'
);
const CinemaPathPanel = lazyWithRetry(
  () => import('./components/CinemaPathPanel').then((m) => ({ default: m.CinemaPathPanel })),
  'cinema-path-panel'
);
const DualScreenModal = lazyWithRetry(
  () => import('./components/DualScreenModal').then((m) => ({ default: m.DualScreenModal })),
  'dual-screen-modal'
);
const HomeDashboardModal = lazyWithRetry(
  () => import('./components/HomeDashboardModal').then((m) => ({ default: m.HomeDashboardModal })),
  'home-dashboard-modal'
);
const ProjectManagerModal = lazyWithRetry(
  () => import('./components/ProjectManagerModal').then((m) => ({ default: m.ProjectManagerModal })),
  'project-manager-modal'
);
const RemoteBuilderPad = lazyWithRetry(
  () => import('./components/RemoteBuilderPad').then((m) => ({ default: m.RemoteBuilderPad })),
  'remote-builder-pad'
);
const RemoteTrackpadDeck = lazyWithRetry(
  () => import('./components/RemoteTrackpadDeck').then((m) => ({ default: m.RemoteTrackpadDeck })),
  'remote-trackpad-deck'
);


export interface StudioWorkspaceAppProps {
  initialMode: AppMode;
  initialSelectedBlockType?: BlockType;
  announcement: string;
  supportEmail?: string;
  isAdminUnlocked: boolean;
  onOpenAdmin: () => void;
  onOpenSupport: () => void;
  onLogoTap: () => void;
  onReturnToLanding: () => void;
  appTheme: AppThemeId;
  onChangeAppTheme: (next: AppThemeId) => void;
}

export function StudioWorkspaceApp({
  initialMode,
  initialSelectedBlockType,
  announcement,
  supportEmail,
  isAdminUnlocked,
  onOpenAdmin,
  onOpenSupport,
  onLogoTap,
  onReturnToLanding,
  appTheme,
  onChangeAppTheme,
}: StudioWorkspaceAppProps) {
  const { t, language } = useI18n();
  const isAutostart = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('autostart') === '1';
  }, []);
  // Users enter the 3D Stage Builder immediately with zero splash blockers
  const [showIntro, setShowIntro] = useState<boolean>(false);
  const [introFading, setIntroFading] = useState<boolean>(false);
  const [appAudioSettings, setAppAudioSettings] = useState<AppAudioSettings>(() =>
    loadAppAudioSettings()
  );
  const [homeDashboardOpen, setHomeDashboardOpen] = useState<boolean>(false);
  const [catalogBookOpen, setCatalogBookOpen] = useState<boolean>(false);
  const [settingsDrawerOpen, setSettingsDrawerOpen] = useState<boolean>(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<AppSettingsTab>('general');
  const [mode, setMode] = useState<AppMode>(() => normalizeAppMode(initialMode));
  const modeRef = useRef<AppMode>(mode);
  modeRef.current = mode;
  // Always start on an empty stage so users build from scratch
  const [blocks, setBlocks] = useState<VoxelBlock[]>([]);
  const [undoStack, setUndoStack] = useState<VoxelBlock[][]>([]);
  const [redoStack, setRedoStack] = useState<VoxelBlock[][]>([]);
  const [selectedBlockType, setSelectedBlockType] = useState<BlockType>(
    initialSelectedBlockType ?? 'stage_block'
  );
  const [stageConfig, setStageConfig] = useState<StageBlockConfig>({
    shape: 'cube',
    scaleW: 2,
    scaleH: 1,
  });
  const [ledConfig, setLedConfig] = useState<LedWallConfig>({
    width: 4,
    height: 2,
    useMedia: false,
    videoPlaying: true,
    mappingMode: 'unified',
  });
  const [trussConfig, setTrussConfig] = useState<TrussConfig>({
    subType: 'truss_vertical',
    spanLength: 2,
    whiteCanopy: true,
  });
  const [workLightEnabled, setWorkLightEnabled] = useState<boolean>(true);
  const [smartSnapEnabled, setSmartSnapEnabled] = useState<boolean>(true);
  const [noLauncherPromptOpen, setNoLauncherPromptOpen] = useState<boolean>(false);
  const [catalogFocusRequest, setCatalogFocusRequest] = useState<CatalogFocusRequest | null>(null);
  const [ledMediaState, setLedMediaState] = useState<LedMediaState>({
    kind: 'none',
    name: '',
    useMedia: false,
    error: null,
  });
  const [audioStatus, setAudioStatus] = useState<AudioStatus>({
    source: 'none',
    isPlaying: false,
    trackName: '',
    error: null,
  });
  const [soundOutput, setSoundOutput] = useState<ControllerSoundOutput>('display');
  const [playbackProgress, setPlaybackProgress] = useState<{ currentTime: number; duration: number }>({
    currentTime: 0,
    duration: 0,
  });
  const [stageAudioUnmuted, setStageAudioUnmuted] = useState<boolean>(false);

  const [buildRotX, setBuildRotX] = useState<number>(0);
  const [buildRotY, setBuildRotY] = useState<number>(0);
  const [buildRotZ, setBuildRotZ] = useState<number>(0);
  const [buildPitchFlip, setBuildPitchFlip] = useState<PitchFlipMode>('upright');
  const [eraserMode, setEraserMode] = useState<boolean>(false);
  const [selectMode, setSelectMode] = useState<boolean>(false);
  const [selectedBlockIds, setSelectedBlockIds] = useState<string[]>([]);
  const [selectedFxBlockId, setSelectedFxBlockId] = useState<string | null>(null);
  const [activeAnchorBlockId, setActiveAnchorBlockId] = useState<string | null>(null);
  const [rfxWindowOpen, setRfxWindowOpen] = useState<boolean>(false);
  const anchorContainerRef = useRef<HTMLDivElement | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const [activeCamPreset, setActiveCamPreset] = useState<CameraPresetId>('front');
  const [cameraPresetRequest, setCameraPresetRequest] = useState<{
    id: CameraPresetId;
    seq: number;
  } | null>(null);

  // Lights OFF by default (masterPower: false = Blackout until user activates POWER ON)
  const [consoleState, setConsoleState] = useState<ConsoleState>(() => ({
    masterPower: false,
    activeGroups: {
      allLasers: true,
      ivlCurtains: true,
      skyLasers: true,
      beamBars: true,
      movingHeads: true,
      ledWall: true,
    },
    dmxGroups: {
      A: true,
      B: true,
      C: true,
      D: true,
    },
    laserPattern: 'fan',
    movementPreset: 'sweep',
    masterDimmer: 0.9,
    manualTiltHeight: 0.48,
    beamSpread: 0.5,
    patternRotate: 0.0,
    movementSpeed: 0.45,
    hazeDensity: 0.42,
    bpm: 128,
    bloomStrength: 0.45,
    beamZoom: 1.0,
    ivlCurtainTilt: 0.15,
    ledBrightness: 1.0,
    colorPalette: 'cyan',
    customColor: '#00f0ff',
    secondaryCustomColor: '#ff1ead',
    dualColorSplit: false,
    rainbowSpeed: 1.0,
    laserColorPalette: 'cyber_cyan',
    laserDualSplit: false,
    lightColorPalette: 'pure_white',
    ledColorPalette: 'original',
    logoLasText: 'BEYOND3D',
    laserGroups: {},
    modelCalibrations: {},
    savedCues: loadSavedCues(),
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
    cinemaPath: createDefaultCinemaPath(),
    laserOverdriveHold: false,
    manualBlinderHold: false,
    manualStrobeHold: false,
    cryoBurst: false,
    sparksBurst: false,
    flamesBurst: false,
    flameCannonHold: false,
    megaSmokeActive: false,
    fireworksSeq: 0,
    fireworkStyle: 'auto',
    fireworkAltitude: 1.0,
    fakeoutHold: false,
    momentaryBlackoutHold: false,
    bassShakeEnabled: true,
    ledBrandBanner: true,
    activeControlMode: null,
    calibrationPreview: false,
    heavyDropSeq: 0,
    activeCamPreset: 'front',
    camPresetSeq: 0,
    tiltBeatAutoActive: false,
    tiltBeatBpm: 150,
    tiltKickSnareHold: false,
    beatSensitivity: 0.65,
    kickSyncEnabled: false,
    snareSyncEnabled: false,
    verticalTiltRange: 0.35,
    audioSyncOffsetMs: 0,
    autoDjEnabled: false,
    autoDjSensitivity: 0.65,
    autoDjDropMacrosEnabled: true,
    autoDjDetectedBpm: 0,
    mirrorRigEditing: false,
    laserSafetyEnabled: true,
    laserSafetyHeight: 1.8,
    laserOcclusion: true,
    floorPreset: (() => {
      try {
        return (localStorage.getItem('beyond3d_floor_preset') as ConsoleState['floorPreset']) || 'arena_marley';
      } catch {
        return 'arena_marley';
      }
    })(),
    builderFloorMode: (() => {
      try {
        const stored = localStorage.getItem('beyond3d_builder_floor_mode');
        return stored === 'venue_floor' || stored === 'cad_grid' ? stored : 'cad_grid';
      } catch {
        return 'cad_grid';
      }
    })(),
    cadOutlinesEnabled: (() => {
      try {
        const stored = localStorage.getItem('beyond3d_cad_outlines');
        return stored === 'false' ? false : stored === 'true' ? true : undefined;
      } catch {
        return undefined;
      }
    })(),
    skyMood: (() => {
      try {
        return (localStorage.getItem('beyond3d_sky_mood') as ConsoleState['skyMood']) || 'night';
      } catch {
        return 'night';
      }
    })(),
    venueSurrounding: (() => {
      try {
        return (
          (localStorage.getItem('beyond3d_venue_surrounding') as ConsoleState['venueSurrounding']) ||
          'none'
        );
      } catch {
        return 'none';
      }
    })(),
    timeOfDay: 1,
    autoSunsetCycle: false,
    wristbandMode: 'off',
    goboPattern: 'none',
    waterfallPyroActive: false,
    streamersSeq: 0,
    arenaBalloonsActive: false,
    kineticWaveActive: false,
    projectionMapping: false,
    multiCamAuto: false,
    fpvDroneCam: false,
    spatialAudioEnabled: false,
  }));

  const [hudHidden, setHudHidden] = useState<boolean>(false);
  const [shareCopied, setShareCopied] = useState<boolean>(false);

  const handleChangeAppTheme = onChangeAppTheme;

  // --- Pro Production Suite State (7 upgrades) ---
  const [graphicsQuality, setGraphicsQuality] = useState<GraphicsQualityTier>(() =>
    loadStoredGraphicsQuality()
  );
  const handleChangeGraphicsQuality = useCallback((next: GraphicsQualityTier) => {
    const clean = normalizeGraphicsQuality(next);
    setGraphicsQuality(clean);
    saveStoredGraphicsQuality(clean);
  }, []);

  // Builder Pro Ergonomics: Mirror L↔R, 3D Transform Gizmo, 7 Layers, GLB + Artist Logo
  const [mirrorBuild, setMirrorBuild] = useState<boolean>(false);
  const [gizmoEnabled, setGizmoEnabled] = useState<boolean>(true);
  const [gizmoMode, setGizmoMode] = useState<'translate' | 'rotate'>('translate');
  const [layerVisibility, setLayerVisibility] = useState<LayerFlags>(() =>
    createDefaultLayerVisibility()
  );
  const [layerLocks, setLayerLocks] = useState<LayerFlags>(() => createDefaultLayerLocks());
  const [customGlbAssets, setCustomGlbAssets] = useState<CustomGlbAsset[]>(() =>
    listCustomGlbAssets()
  );
  const [activeGlbId, setActiveGlbId] = useState<string | null>(null);
  const [customLogoName, setCustomLogoName] = useState<string | null>(null);
  const [customLogoVersion, setCustomLogoVersion] = useState<number>(0);

  // Cue List Smooth Fade Time
  const [cueFadeSec, setCueFadeSec] = useState<number>(1.5);
  const cueFadeRafRef = useRef<number | null>(null);

  // Timecode Show Timeline
  const [timecodeOpen, setTimecodeOpen] = useState<boolean>(false);
  const [timecodeShow, setTimecodeShow] = useState<TimecodeShow>(() =>
    loadStoredTimecodeShow()
  );
  const [timecodePlaying, setTimecodePlaying] = useState<boolean>(false);
  const [timecodePlayhead, setTimecodePlayhead] = useState<number>(0);
  const [timecodeLoop, setTimecodeLoop] = useState<boolean>(true);
  const [timecodeSyncTrack, setTimecodeSyncTrack] = useState<boolean>(false);
  const [waveformBars, setWaveformBars] = useState<number[] | null>(null);
  const timecodeLastStepRef = useRef<number>(-1);
  const timecodePlayheadRef = useRef<number>(timecodePlayhead);
  timecodePlayheadRef.current = timecodePlayhead;
  const timecodePlayingRef = useRef<boolean>(timecodePlaying);
  timecodePlayingRef.current = timecodePlaying;
  const timecodeShowRef = useRef<TimecodeShow>(timecodeShow);
  timecodeShowRef.current = timecodeShow;
  const timecodeBurstTimersRef = useRef<number[]>([]);

  useEffect(() => {
    saveStoredTimecodeShow(timecodeShow);
  }, [timecodeShow]);

  // Stage Plot & Production Sheet Modal
  const [stagePlotOpen, setStagePlotOpen] = useState<boolean>(false);
  // FOH Cue List Programmer & Client Preview Presentation Lock
  const [cueProgrammerOpen, setCueProgrammerOpen] = useState<boolean>(false);
  const [clientPreviewMode, setClientPreviewMode] = useState<boolean>(false);
  const midiOpenRef = useRef<boolean>(false);
  const recorderOpenRef = useRef<boolean>(false);
  // Zero-re-render audio telemetry ref feeding LiveAudioMeters
  const audioMetricsRef = useRef<AudioMetrics | null>(null);

  // Canvas handle ref shared with useShowRecorder & StageCanvas
  const stageCanvasHandleRef = useRef<StageCanvasHandle | null>(null);

  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false
  );
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState<boolean>(true);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const mq = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsMobileViewport(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const audioEngine = useMemo(() => new AudioEngine(), []);
  const ambientAudio = useMemo(() => new AmbientBuilderAudio(), []);
  const crowdAudio = useMemo(() => new CrowdAudioEngine(), []);
  const ledMediaManager = useMemo(() => new LedMediaManager(), []);
  const welcomeTriggeredRef = useRef<boolean>(false);
  const blockSeqRef = useRef(1);
  const statusTimerRef = useRef<number | null>(null);
  const autoDropReleaseTimerRef = useRef<number | null>(null);
  const autoDropStrobeTimerRef = useRef<number | null>(null);
  const lastAutoDropAtRef = useRef<number>(0);
  const lastBpmUiCommitAtRef = useRef<number>(0);
  const lastCrowdAudioSyncRef = useRef<number>(0);
  const handleAudioMetricsFrame = useCallback(
    (metrics: AudioMetrics) => {
      audioMetricsRef.current = metrics;
      const now = performance.now();
      if (now - lastCrowdAudioSyncRef.current < 120) return;
      lastCrowdAudioSyncRef.current = now;
      crowdAudio.syncConsoleAndEnergy(liveConsoleRef.current, metrics.energy);
    },
    [crowdAudio]
  );

  // Keep screen awake during active sessions (critical for mobile Stage Display & Controller)
  useWakeLock(true);

  // Dual-Screen remote sync state (PeerJS WebRTC online link)
  const [dualRole, setDualRole] = useState<DualScreenRole>('none');
  const [dualStatus, setDualStatus] = useState<DualConnectionStatus>('idle');
  const [dualRoomCode, setDualRoomCode] = useState<string>('');
  const [dualError, setDualError] = useState<string | null>(null);
  const [dualModalOpen, setDualModalOpen] = useState<boolean>(false);
  const [remoteLocal3dPreview, setRemoteLocal3dPreview] = useState<boolean>(false);
  const [remotePadView, setRemotePadView] = useState<'trackpad' | 'blueprint'>('trackpad');
  const [remoteControllerMode, setRemoteControllerMode] = useState<AppMode>('console');
  const [remoteCursorOverlay, setRemoteCursorOverlay] = useState<{
    visible: boolean;
    nx: number;
    ny: number;
    clickSeq: number;
    clickButton: 'left' | 'right';
    hoverInfo: RemoteCursorHoverInfo | null;
  }>({
    visible: false,
    nx: 0.5,
    ny: 0.5,
    clickSeq: 0,
    clickButton: 'left',
    hoverInfo: null,
  });
  const [remoteHoverHitBlockId, setRemoteHoverHitBlockId] = useState<string | null>(null);
  const lastSentHoverKeyRef = useRef<string>('');
  const [badgeFaded, setBadgeFaded] = useState<boolean>(false);
  const [cleanCinemaMode, setCleanCinemaMode] = useState<boolean>(false);
  const [isPackagingZip, setIsPackagingZip] = useState<boolean>(false);

  // Live External VJ Stream (PeerJS 4-digit link -> LED Video Wall VideoTexture)
  const [vjStreamStatus, setVjStreamStatus] = useState<VjStreamStatus>('idle');
  const [vjStreamCode, setVjStreamCode] = useState<string>('');
  const [vjStreamError, setVjStreamError] = useState<string | null>(null);

  // Project Manager state (IndexedDB primary + legacy localStorage migration + JSON export/import)
  const [savedProjects, setSavedProjects] = useState<SavedStageProject[]>(() => loadSavedProjects());
  useEffect(() => {
    let active = true;
    void hydrateSavedProjectsFromIndexedDb().then((hydrated) => {
      if (active) setSavedProjects(hydrated);
    });
    return () => {
      active = false;
    };
  }, []);
  const [customStageSets, setCustomStageSets] = useState<CustomStageSet[]>(() =>
    loadCustomStageSets()
  );
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    getStoredActiveProjectId()
  );
  const [projectModalOpen, setProjectModalOpen] = useState<boolean>(false);
  const [projectModalTab, setProjectModalTab] = useState<ProjectModalTab>('save');
  const [stageSetsModalOpen, setStageSetsModalOpen] = useState<boolean>(false);
  const [camPathModalOpen, setCamPathModalOpen] = useState<boolean>(false);

  const remoteAudioRef = useRef<{ metrics: AudioMetrics; receivedAt: number } | null>(null);
  const remoteBeatTriggerRef = useRef<{ kickSeq: number; snareSeq: number }>({
    kickSeq: 0,
    snareSeq: 0,
  });
  const remoteAudioElRef = useRef<HTMLAudioElement | null>(null);
  const remoteAudioStreamRef = useRef<MediaStream | null>(null);
  const soundOutputRef = useRef<ControllerSoundOutput>(soundOutput);
  const stageAudioUnmutedRef = useRef<boolean>(stageAudioUnmuted);
  soundOutputRef.current = soundOutput;
  stageAudioUnmutedRef.current = stageAudioUnmuted;
  const blocksRef = useRef(blocks);
  const consoleStateRef = useRef(consoleState);
  const liveConsoleRef = useRef<ConsoleState>(consoleState);
  const stageConfigRef = useRef(stageConfig);
  const ledConfigRef = useRef(ledConfig);
  const trussConfigRef = useRef(trussConfig);
  const savedProjectsRef = useRef(savedProjects);
  const activeProjectIdRef = useRef(activeProjectId);
  const dualRoleRef = useRef(dualRole);
  const dualStatusRef = useRef(dualStatus);
  const livePatchQueueRef = useRef<Partial<ConsoleState>>({});
  const reactCommitTimerRef = useRef<number | null>(null);
  const peerSyncTimerRef = useRef<number | null>(null);
  const lastPeerSentAtRef = useRef<number>(0);
  const skipNextBlocksBroadcastRef = useRef<boolean>(false);
  const skipNextBuilderBroadcastRef = useRef<boolean>(false);
  const selectedBlockIdsRef = useRef<string[]>(selectedBlockIds);
  selectedBlockIdsRef.current = selectedBlockIds;
  const layerLocksRef = useRef<LayerFlags>(layerLocks);
  layerLocksRef.current = layerLocks;
  const builderSyncSnapshotRef = useRef({
    selectedBlockType,
    stageConfig,
    ledConfig,
    trussConfig,
    buildRotX,
    buildRotY,
    buildRotZ,
    buildPitchFlip,
    workLightEnabled,
    smartSnapEnabled,
    mirrorBuild,
    eraserMode,
    selectMode,
    selectedBlockIds,
    selectedFxBlockId,
    activeGlbId,
  });
  builderSyncSnapshotRef.current = {
    selectedBlockType,
    stageConfig,
    ledConfig,
    trussConfig,
    buildRotX,
    buildRotY,
    buildRotZ,
    buildPitchFlip,
    workLightEnabled,
    smartSnapEnabled,
    mirrorBuild,
    eraserMode,
    selectMode,
    selectedBlockIds,
    selectedFxBlockId,
    activeGlbId,
  };

  blocksRef.current = blocks;
  consoleStateRef.current = consoleState;
  stageConfigRef.current = stageConfig;
  ledConfigRef.current = ledConfig;
  trussConfigRef.current = trussConfig;
  savedProjectsRef.current = savedProjects;
  activeProjectIdRef.current = activeProjectId;
  dualRoleRef.current = dualRole;
  dualStatusRef.current = dualStatus;

  const peerManagerRef = useRef<DualScreenPeerManager | null>(null);
  if (!peerManagerRef.current) {
    peerManagerRef.current = new DualScreenPeerManager({
      onStatusChange: () => {},
      onMessage: () => {},
      onPeerConnected: () => {},
      onPeerDisconnected: () => {},
    });
  }

  const vjPeerManagerRef = useRef<VjStreamPeerManager | null>(null);
  const incomingMediaChunksRef = useRef<{
    transferId: string;
    name: string;
    mimeType: string;
    totalChunks: number;
    parts: ArrayBuffer[];
  } | null>(null);
  if (!vjPeerManagerRef.current) {
    vjPeerManagerRef.current = new VjStreamPeerManager({
      onStatusChange: () => {},
      onVideoStream: () => {},
    });
  }

  const flashStatus = useCallback((msg: string, durationMs = 2600) => {
    setStatusMessage(msg);
    if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
    statusTimerRef.current = window.setTimeout(() => setStatusMessage(null), durationMs);
  }, []);

  useEffect(() => {
    const manager = peerManagerRef.current!;
    manager.updateCallbacks({
      onStatusChange: (status, roomCode, error) => {
        setDualRole(manager.getRole());
        setDualStatus(status);
        setDualRoomCode(roomCode);
        setDualError(error);
      },
      onPeerConnected: () => {
        const role = manager.getRole();
        setDualModalOpen(false);
        if (role === 'controller') {
          const curMode = normalizeAppMode(modeRef.current);
          if (curMode !== 'builder') {
            setMode('console');
          }
          const cleanConsole: ConsoleState = {
            ...liveConsoleRef.current,
            calibrationPreview: false,
          };
          liveConsoleRef.current = cleanConsole;
          setConsoleState(cleanConsole);
          audioEngine.setLocalMuted(soundOutputRef.current === 'display');
          manager.send({ type: 'REQUEST_STATE' });
          const bSnap = builderSyncSnapshotRef.current;
          manager.send({
            type: 'BUILDER_STATE_SYNC',
            controllerMode: curMode === 'builder' ? curMode : 'console',
            selectedBlockType: bSnap.selectedBlockType,
            stageConfig: bSnap.stageConfig,
            ledConfig: bSnap.ledConfig,
            trussConfig: bSnap.trussConfig,
            buildRotX: bSnap.buildRotX,
            buildRotY: bSnap.buildRotY,
            buildRotZ: bSnap.buildRotZ,
            buildPitchFlip: bSnap.buildPitchFlip,
            workLightEnabled: bSnap.workLightEnabled,
            smartSnapEnabled: bSnap.smartSnapEnabled,
            mirrorBuild: bSnap.mirrorBuild,
            eraserMode: bSnap.eraserMode,
            selectMode: bSnap.selectMode,
            selectedBlockIds: bSnap.selectedBlockIds,
            selectedFxBlockId: bSnap.selectedFxBlockId,
            activeGlbId: bSnap.activeGlbId,
          });
          const src = audioEngine.getSource();
          if (src === 'file' || src === 'synth' || src === 'mic') {
            const stream = audioEngine.getOutboundStream();
            if (stream) manager.startAudioCall(stream);
          }
          flashStatus(
            curMode === 'builder'
              ? 'Linked! Trackpad + Keyboard ready · iPhone is 3D Monitor'
              : 'Linked to Stage Display'
          );
        } else if (role === 'display') {
          flashStatus('Controller linked');
        }
      },
      onPeerDisconnected: () => {
        remoteAudioRef.current = null;
        remoteAudioStreamRef.current = null;
        setRemoteControllerMode('console');
        setRemoteHoverHitBlockId(null);
        lastSentHoverKeyRef.current = '';
        setRemoteCursorOverlay((prev) => ({
          ...prev,
          visible: false,
          hoverInfo: null,
        }));
        audioEngine.detachRemoteStream();
        if (remoteAudioElRef.current) {
          remoteAudioElRef.current.srcObject = null;
        }
      },
      onRemoteAudioStream: (stream) => {
        remoteAudioStreamRef.current = stream;
        if (stream) {
          audioEngine.attachRemoteStream(stream);
          const el = remoteAudioElRef.current;
          if (el) {
            el.srcObject = stream;
            (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
            el.setAttribute('playsinline', 'true');
            el.autoplay = true;
            el.volume = 1;
            if (stageAudioUnmutedRef.current) {
              el.muted = false;
              void el.play().catch(() => {});
            } else {
              el.muted = false;
              void el.play().catch(() => {
                el.muted = true;
                void el.play().catch(() => {});
              });
            }
          }
        } else {
          audioEngine.detachRemoteStream();
          if (remoteAudioElRef.current) {
            remoteAudioElRef.current.srcObject = null;
          }
        }
      },
      onMessage: (msg: DualSyncMessage) => {
        switch (msg.type) {
          case 'SYNC_STATE': {
            if (Array.isArray(msg.blocks)) {
              if (
                manager.getRole() === 'controller' &&
                msg.blocks.length === 0 &&
                blocksRef.current.length > 0
              ) {
                manager.send({
                  type: 'SYNC_STATE',
                  blocks: blocksRef.current,
                  consoleState: liveConsoleRef.current,
                  ledConfig: ledConfigRef.current,
                });
                break;
              }
              skipNextBlocksBroadcastRef.current = true;
              setBlocks(msg.blocks);
            }
            if (reactCommitTimerRef.current) {
              window.clearTimeout(reactCommitTimerRef.current);
              reactCommitTimerRef.current = null;
            }
            setConsoleState((prev) => {
              const next: ConsoleState = {
                ...prev,
                ...msg.consoleState,
                activeGroups: msg.consoleState.activeGroups ?? prev.activeGroups,
                dmxGroups: msg.consoleState.dmxGroups ?? prev.dmxGroups,
                modelCalibrations: msg.consoleState.modelCalibrations ?? prev.modelCalibrations,
                savedCues: msg.consoleState.savedCues ?? prev.savedCues,
              };
              liveConsoleRef.current = next;
              return next;
            });
            setLedConfig((prev) => ({ ...prev, ...msg.ledConfig }));
            break;
          }
          case 'BLOCKS_SYNC': {
            if (Array.isArray(msg.blocks)) {
              const incomingBlocks = msg.blocks;
              skipNextBlocksBroadcastRef.current = true;
              if (manager.getRole() === 'controller') {
                const newestId = findNewestAddedBlockId(blocksRef.current, incomingBlocks);
                if (newestId) {
                  setActiveAnchorBlockId(newestId);
                }
                setBlocks((prev) => {
                  if (prev !== incomingBlocks) {
                    setUndoStack((u) => [...u.slice(-49), prev]);
                    setRedoStack([]);
                  }
                  return incomingBlocks;
                });
              } else {
                setBlocks(incomingBlocks);
              }
            }
            break;
          }
          case 'REQUEST_STATE': {
            manager.send({
              type: 'SYNC_STATE',
              blocks: blocksRef.current,
              consoleState: liveConsoleRef.current,
              ledConfig: ledConfigRef.current,
            });
            if (manager.getRole() === 'display') {
              const activeSaved = activeProjectIdRef.current
                ? savedProjectsRef.current.find((p) => p.id === activeProjectIdRef.current)
                : undefined;
              const targetProject =
                blocksRef.current.length > 0
                  ? {
                      version: 1 as const,
                      id: activeSaved?.id ?? activeProjectIdRef.current ?? createProjectId(),
                      name: activeSaved?.name || 'Stage Display Custom Build',
                      updatedAt: activeSaved?.updatedAt ?? Date.now(),
                      blocks: blocksRef.current,
                      stageConfig: stageConfigRef.current,
                      ledConfig: ledConfigRef.current,
                      trussConfig: trussConfigRef.current,
                      modelCalibrations: liveConsoleRef.current.modelCalibrations ?? {},
                      laserGroups: liveConsoleRef.current.laserGroups ?? {},
                      logoLasText: liveConsoleRef.current.logoLasText || 'BEYOND3D',
                      savedCues: liveConsoleRef.current.savedCues ?? [],
                      activeControlMode: liveConsoleRef.current.activeControlMode ?? null,
                    }
                  : activeSaved ?? savedProjectsRef.current[0];
              if (targetProject && targetProject.blocks.length > 0) {
                manager.send({
                  type: 'STAGE_PROJECT_SYNC',
                  project: targetProject,
                  sourceRole: 'display',
                  autoApply: blocksRef.current.length > 0,
                });
              }
            }
            break;
          }
          case 'CONSOLE_PATCH': {
            liveConsoleRef.current = { ...liveConsoleRef.current, ...msg.patch };
            setConsoleState((prev) => ({ ...prev, ...msg.patch }));
            if (msg.patch.activeCamPreset) {
              setActiveCamPreset(msg.patch.activeCamPreset);
            }
            break;
          }
          case 'CAMERA_PRESET': {
            setActiveCamPreset(msg.preset);
            setCameraPresetRequest({ id: msg.preset, seq: msg.seq });
            liveConsoleRef.current = {
              ...liveConsoleRef.current,
              cinemaOrbit: false,
              activeCamPreset: msg.preset,
              camPresetSeq: msg.seq,
            };
            setConsoleState((prev) => ({
              ...prev,
              cinemaOrbit: false,
              activeCamPreset: msg.preset,
              camPresetSeq: msg.seq,
            }));
            break;
          }
          case 'LASER_GROUP_PATCH': {
            setConsoleState((prev) => {
              const existing: LaserGroupOverride = prev.laserGroups[msg.modelId] ?? {
                enabled: true,
                colorPalette: 'inherit',
                customColor: '#00f0ff',
                pattern: 'inherit',
              };
              const next: ConsoleState = {
                ...prev,
                laserGroups: {
                  ...prev.laserGroups,
                  [msg.modelId]: { ...existing, ...msg.patch },
                },
              };
              liveConsoleRef.current = next;
              return next;
            });
            break;
          }
          case 'LED_CONFIG_PATCH': {
            setLedConfig((prev) => ({ ...prev, ...msg.patch }));
            if (msg.patch.useMedia !== undefined) {
              setLedMediaState((prev) => ({ ...prev, useMedia: msg.patch.useMedia! }));
            }
            break;
          }
          case 'LED_MEDIA_FILE': {
            const file = new File([msg.data], msg.name, { type: msg.mimeType });
            void ledMediaManager
              .loadMediaFile(file)
              .then((res) => {
                setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
                setLedMediaState({
                  kind: res.kind,
                  name: res.name,
                  sizeBytes: res.sizeBytes,
                  useMedia: true,
                  loading: false,
                  error: null,
                });
              })
              .catch(() => {
                // ignore malformed remote media
              });
            break;
          }
          case 'LED_MEDIA_CHUNK_START': {
            incomingMediaChunksRef.current = {
              transferId: msg.transferId,
              name: msg.name,
              mimeType: msg.mimeType,
              totalChunks: msg.totalChunks,
              parts: new Array<ArrayBuffer>(msg.totalChunks),
            };
            setLedMediaState((prev) => ({ ...prev, loading: true, error: null }));
            break;
          }
          case 'LED_MEDIA_CHUNK': {
            const cur = incomingMediaChunksRef.current;
            if (cur && cur.transferId === msg.transferId && msg.index >= 0 && msg.index < cur.totalChunks) {
              cur.parts[msg.index] = msg.data;
            }
            break;
          }
          case 'LED_MEDIA_CHUNK_END': {
            const cur = incomingMediaChunksRef.current;
            if (cur && cur.transferId === msg.transferId) {
              incomingMediaChunksRef.current = null;
              const validParts = cur.parts.filter(Boolean);
              const blob = new Blob(validParts, { type: cur.mimeType || 'video/mp4' });
              const file = new File([blob], cur.name, { type: cur.mimeType || 'video/mp4' });
              void ledMediaManager
                .loadMediaFile(file)
                .then((res) => {
                  setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
                  setLedMediaState({
                    kind: res.kind,
                    name: res.name,
                    sizeBytes: res.sizeBytes,
                    useMedia: true,
                    loading: false,
                    error: null,
                  });
                })
                .catch((err) => {
                  setLedMediaState((prev) => ({
                    ...prev,
                    loading: false,
                    error: err instanceof Error ? err.message : 'Remote media load failed.',
                  }));
                });
            }
            break;
          }
          case 'LED_MEDIA_CLEAR': {
            incomingMediaChunksRef.current = null;
            ledMediaManager.clearMedia();
            setLedConfig((prev) => ({ ...prev, useMedia: false }));
            setLedMediaState({
              kind: 'none',
              name: '',
              sizeBytes: 0,
              useMedia: false,
              loading: false,
              error: null,
            });
            break;
          }
          case 'AUDIO_METRICS': {
            if (
              manager.getRole() === 'display' &&
              (!audioEngine.hasLiveRemoteStream() || audioEngine.isContextSuspended())
            ) {
              remoteAudioRef.current = {
                metrics: msg.metrics,
                receivedAt: performance.now(),
              };
            }
            break;
          }
          case 'VJ_STREAM_CONNECT': {
            vjPeerManagerRef.current?.connect(msg.code);
            break;
          }
          case 'VJ_STREAM_DISCONNECT': {
            vjPeerManagerRef.current?.disconnect();
            break;
          }
          case 'VJ_STREAM_STATUS': {
            setVjStreamStatus(msg.status);
            setVjStreamCode(msg.code);
            setVjStreamError(msg.error);
            if (msg.status === 'streaming') {
              setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
              setLedMediaState({
                kind: 'stream',
                name: `VJ Stream #${msg.code}`,
                useMedia: true,
                error: null,
              });
            } else if (msg.status === 'idle') {
              setLedMediaState((prev) =>
                prev.kind === 'stream'
                  ? { kind: 'none', name: '', useMedia: false, error: null }
                  : prev
              );
            }
            break;
          }
          case 'STAGE_PROJECT_SYNC': {
            try {
              const incoming = normalizeSavedProject(
                {
                  ...msg.project,
                  syncedFromDisplay: msg.sourceRole === 'display',
                  syncedAt: Date.now(),
                },
                msg.project?.name || 'Synced Stage'
              );
              void upsertSavedProjectAsync(incoming).then((saveRes) => {
                setSavedProjects(saveRes.projects);
                if (!saveRes.ok) {
                  warnStorageFailure(saveRes.quotaExceeded);
                }
              });
              if (msg.autoApply !== false) {
                skipNextBlocksBroadcastRef.current = true;
                setBlocks(incoming.blocks);
                setStageConfig(incoming.stageConfig);
                setLedConfig(incoming.ledConfig);
                setTrussConfig(incoming.trussConfig);
                setEraserMode(false);
                setSelectMode(false);
                setSelectedBlockIds([]);
                setSelectedFxBlockId(null);
                try {
                  localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(incoming.savedCues));
                } catch {
                  // ignore quota
                }
                const nextConsole: ConsoleState = {
                  ...liveConsoleRef.current,
                  modelCalibrations: incoming.modelCalibrations ?? {},
                  laserGroups: incoming.laserGroups ?? {},
                  logoLasText: incoming.logoLasText || 'BEYOND3D',
                  savedCues: incoming.savedCues,
                  activeCueId: null,
                  activeControlMode: incoming.activeControlMode ?? null,
                };
                liveConsoleRef.current = nextConsole;
                setConsoleState(nextConsole);
                setActiveProjectId(incoming.id);
                setStoredActiveProjectId(incoming.id);
              }
              manager.send({
                type: 'STAGE_PROJECT_SYNC_ACK',
                projectId: incoming.id,
                projectName: incoming.name,
              });
              flashStatus(
                msg.sourceRole === 'display'
                  ? `Custom Stage "${incoming.name}" Synced & Saved from Stage Display`
                  : `Custom Stage "${incoming.name}" Synced & Saved`,
                3800
              );
            } catch {
              // ignore malformed project payload
            }
            break;
          }
          case 'STAGE_PROJECT_SYNC_ACK': {
            flashStatus(`Synced & saved "${msg.projectName}" on Remote`, 3200);
            break;
          }
          case 'BUILDER_STATE_SYNC': {
            setRemoteControllerMode(normalizeAppMode(msg.controllerMode));
            setSelectedBlockType(msg.selectedBlockType);
            setStageConfig(msg.stageConfig);
            setLedConfig((prev) => ({ ...prev, ...msg.ledConfig }));
            setTrussConfig(msg.trussConfig);
            setBuildRotX(msg.buildRotX);
            setBuildRotY(msg.buildRotY);
            setBuildRotZ(msg.buildRotZ);
            setBuildPitchFlip(msg.buildPitchFlip);
            setWorkLightEnabled(msg.workLightEnabled);
            setSmartSnapEnabled(msg.smartSnapEnabled);
            if (msg.mirrorBuild !== undefined) {
              setMirrorBuild(msg.mirrorBuild);
            }
            setEraserMode(msg.eraserMode);
            setSelectMode(msg.selectMode);
            setSelectedBlockIds(msg.selectedBlockIds);
            if (msg.selectedFxBlockId !== undefined) {
              setSelectedFxBlockId(msg.selectedFxBlockId);
            }
            if (msg.activeGlbId !== undefined) {
              setActiveGlbId(msg.activeGlbId);
            }
            if (msg.controllerMode === 'console') {
              stageCanvasHandleRef.current?.setRemoteCursor(0.5, 0.5, false);
              setRemoteCursorOverlay((prev) => ({ ...prev, visible: false, hoverInfo: null }));
            }
            break;
          }
          case 'BUILDER_SELECTION_SYNC': {
            skipNextBuilderBroadcastRef.current = true;
            setSelectedBlockIds(msg.selectedBlockIds);
            if (msg.selectedFxBlockId !== undefined) {
              setSelectedFxBlockId(msg.selectedFxBlockId);
            }
            break;
          }
          case 'REMOTE_CURSOR_MOVE': {
            const hoverInfo =
              stageCanvasHandleRef.current?.setRemoteCursor(msg.nx, msg.ny, msg.visible) ?? null;
            if (msg.visible && msg.brushSelect && hoverInfo?.hitBlockId) {
              const hitId = hoverInfo.hitBlockId;
              const hitBlock = blocksRef.current.find((b) => b.id === hitId);
              const locked = hitBlock
                ? Boolean(layerLocksRef.current[classifyBlockLayer(hitBlock.type)])
                : false;
              if (!locked) {
                setSelectedBlockIds((prev) => {
                  if (prev.includes(hitId)) return prev;
                  const next = [...prev, hitId];
                  if (
                    dualRoleRef.current === 'display' &&
                    dualStatusRef.current === 'connected'
                  ) {
                    peerManagerRef.current?.send({
                      type: 'BUILDER_SELECTION_SYNC',
                      selectedBlockIds: next,
                    });
                  }
                  return next;
                });
              }
            }
            setRemoteCursorOverlay((prev) => ({
              ...prev,
              visible: msg.visible,
              nx: msg.nx,
              ny: msg.ny,
              hoverInfo,
            }));
            const moveHoverId = msg.visible ? (hoverInfo?.hitBlockId ?? null) : null;
            const moveHoverKey = `${moveHoverId ?? ''}|${hoverInfo?.snapLocked ? 1 : 0}`;
            if (moveHoverKey !== lastSentHoverKeyRef.current) {
              lastSentHoverKeyRef.current = moveHoverKey;
              manager.send({
                type: 'REMOTE_CURSOR_HOVER_INFO',
                hitBlockId: moveHoverId,
                coords: hoverInfo?.coords ?? null,
                snapLocked: Boolean(hoverInfo?.snapLocked),
              });
            }
            break;
          }
          case 'REMOTE_CURSOR_CLICK': {
            stageCanvasHandleRef.current?.triggerRemoteClick(msg.nx, msg.ny, msg.button);
            const hoverInfo =
              stageCanvasHandleRef.current?.setRemoteCursor(msg.nx, msg.ny, true) ?? null;
            setRemoteCursorOverlay((prev) => ({
              ...prev,
              visible: true,
              nx: msg.nx,
              ny: msg.ny,
              clickSeq: prev.clickSeq + 1,
              clickButton: msg.button,
              hoverInfo,
            }));
            const clickHoverId = hoverInfo?.hitBlockId ?? null;
            lastSentHoverKeyRef.current = `${clickHoverId ?? ''}|${hoverInfo?.snapLocked ? 1 : 0}`;
            manager.send({
              type: 'REMOTE_CURSOR_HOVER_INFO',
              hitBlockId: clickHoverId,
              coords: hoverInfo?.coords ?? null,
              snapLocked: Boolean(hoverInfo?.snapLocked),
            });
            break;
          }
          case 'REMOTE_CURSOR_HOVER_INFO': {
            if (manager.getRole() === 'controller') {
              setRemoteHoverHitBlockId(msg.hitBlockId ?? null);
            }
            break;
          }
          case 'REMOTE_CAMERA_ORBIT': {
            stageCanvasHandleRef.current?.applyRemoteCameraDelta(
              msg.dAzimuth,
              msg.dPolar,
              msg.dZoom,
              msg.dPanX,
              msg.dPanY
            );
            break;
          }
        }
      },
    });
  }, [audioEngine, flashStatus, ledMediaManager]);

  useEffect(() => {
    const vjManager = vjPeerManagerRef.current!;
    vjManager.updateCallbacks({
      onStatusChange: (status, code, error) => {
        setVjStreamStatus(status);
        setVjStreamCode(code);
        setVjStreamError(error);
        if (dualRoleRef.current === 'display' && dualStatusRef.current === 'connected') {
          peerManagerRef.current?.send({
            type: 'VJ_STREAM_STATUS',
            status,
            code,
            error,
          });
        }
      },
      onVideoStream: (stream, code) => {
        if (stream) {
          const res = ledMediaManager.loadMediaStream(stream, `VJ Stream #${code}`);
          setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
          setLedMediaState({
            kind: res.kind,
            name: res.name,
            useMedia: true,
            error: null,
          });
          if (liveConsoleRef.current.ledColorPalette !== 'original') {
            liveConsoleRef.current = {
              ...liveConsoleRef.current,
              ledColorPalette: 'original',
            };
            setConsoleState((prev) => ({ ...prev, ledColorPalette: 'original' }));
          }
          flashStatus(`Live VJ Stream #${code} active`);
        } else if (ledMediaManager.getKind() === 'stream') {
          ledMediaManager.clearMedia();
          setLedConfig((prev) => ({ ...prev, useMedia: false }));
          setLedMediaState({
            kind: 'none',
            name: '',
            useMedia: false,
            error: null,
          });
        }
      },
    });
  }, [flashStatus, ledMediaManager]);

  // Auto-broadcast every stage block change when linked (bidirectional between Controller & Display)
  useEffect(() => {
    if ((dualRole !== 'controller' && dualRole !== 'display') || dualStatus !== 'connected') {
      return;
    }
    if (skipNextBlocksBroadcastRef.current) {
      skipNextBlocksBroadcastRef.current = false;
      return;
    }
    peerManagerRef.current?.send({ type: 'BLOCKS_SYNC', blocks });
  }, [blocks, dualRole, dualStatus]);

  // Broadcast controller builder tool/mode/rotation state to iPhone Builder Monitor
  useEffect(() => {
    if (dualRole !== 'controller' || dualStatus !== 'connected') return;
    if (skipNextBuilderBroadcastRef.current) {
      skipNextBuilderBroadcastRef.current = false;
      return;
    }
    peerManagerRef.current?.send({
      type: 'BUILDER_STATE_SYNC',
      controllerMode: mode,
      selectedBlockType,
      stageConfig,
      ledConfig,
      trussConfig,
      buildRotX,
      buildRotY,
      buildRotZ,
      buildPitchFlip,
      workLightEnabled,
      smartSnapEnabled,
      mirrorBuild,
      eraserMode,
      selectMode,
      selectedBlockIds,
      selectedFxBlockId,
      activeGlbId,
    });
  }, [
    dualRole,
    dualStatus,
    mode,
    selectedBlockType,
    stageConfig,
    ledConfig,
    trussConfig,
    buildRotX,
    buildRotY,
    buildRotZ,
    buildPitchFlip,
    workLightEnabled,
    smartSnapEnabled,
    mirrorBuild,
    eraserMode,
    selectMode,
    selectedBlockIds,
    selectedFxBlockId,
    activeGlbId,
  ]);

  // Keep LED Video Wall playback synchronized with ledConfig.videoPlaying
  useEffect(() => {
    ledMediaManager.setVideoPlaying(ledConfig.videoPlaying ?? true);
  }, [ledMediaManager, ledConfig.videoPlaying, ledMediaState.kind]);

  // Auto-fade the Stage Display Room Code badge 5s after connecting
  useEffect(() => {
    if (dualRole === 'display' && dualStatus === 'connected') {
      setBadgeFaded(false);
      const timer = window.setTimeout(() => setBadgeFaded(true), 5000);
      return () => window.clearTimeout(timer);
    }
    setBadgeFaded(false);
    if (dualRole !== 'display') {
      setCleanCinemaMode(false);
    }
    return undefined;
  }, [dualRole, dualStatus]);

  useEffect(() => {
    audioEngine.setBeatSensitivity(
      consoleState.autoDjSensitivity ?? consoleState.beatSensitivity ?? 0.65
    );
  }, [audioEngine, consoleState.autoDjSensitivity, consoleState.beatSensitivity]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) window.clearTimeout(statusTimerRef.current);
      if (reactCommitTimerRef.current) window.clearTimeout(reactCommitTimerRef.current);
      if (peerSyncTimerRef.current) window.clearTimeout(peerSyncTimerRef.current);
      if (autoDropReleaseTimerRef.current) window.clearTimeout(autoDropReleaseTimerRef.current);
      if (autoDropStrobeTimerRef.current) window.clearTimeout(autoDropStrobeTimerRef.current);
      peerManagerRef.current?.disconnect();
      vjPeerManagerRef.current?.disconnect();
      audioEngine.dispose();
      ambientAudio.dispose();
      crowdAudio.dispose();
      ledMediaManager.dispose();
    };
  }, [audioEngine, ambientAudio, crowdAudio, ledMediaManager]);

  // Persist audio & startup settings and keep ambient & crowd synth volume synchronized
  useEffect(() => {
    saveAppAudioSettings(appAudioSettings);
    ambientAudio.setVolume(appAudioSettings.ambientVolume);
    crowdAudio.setEnabled(appAudioSettings.crowdSfxEnabled);
    crowdAudio.setVolume(appAudioSettings.crowdSfxVolume);
  }, [appAudioSettings, ambientAudio, crowdAudio]);

  // Unlock procedural Web Audio crowd engine upon first user interaction & react to stage drops/pyro/strobes
  useEffect(() => {
    const onUnlock = () => {
      void crowdAudio.unlockAndStart();
    };
    window.addEventListener('pointerdown', onUnlock, { passive: true });
    window.addEventListener('keydown', onUnlock, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onUnlock);
      window.removeEventListener('keydown', onUnlock);
    };
  }, [crowdAudio]);

  useEffect(() => {
    crowdAudio.syncConsoleAndEnergy(consoleState);
  }, [crowdAudio, consoleState]);

  // Auto-play / auto-pause ambient lo-fi builder synth (pauses in Live Console, Auto-DJ Mic Sync, MP3 track, or Display)
  const ambientShouldPlay = shouldAmbientPlay({
    ambientEnabled: appAudioSettings.ambientMusicEnabled,
    mode,
    autoDjEnabled: Boolean(consoleState.autoDjEnabled),
    trackPlaying: audioStatus.source === 'file' && audioStatus.isPlaying,
    dualRole,
  });

  useEffect(() => {
    if (!ambientShouldPlay) {
      ambientAudio.stop(450);
      return undefined;
    }

    let cancelled = false;
    let cleanupListeners: (() => void) | null = null;

    const tryStart = async () => {
      const ok = await ambientAudio.start(appAudioSettings.ambientVolume);
      if (cancelled || ok) {
        cleanupListeners?.();
        return;
      }
      if (!cleanupListeners) {
        const onGesture = () => {
          void ambientAudio.start(appAudioSettings.ambientVolume).then((started) => {
            if (started) cleanupListeners?.();
          });
        };
        window.addEventListener('pointerdown', onGesture, { passive: true });
        window.addEventListener('keydown', onGesture, { passive: true });
        cleanupListeners = () => {
          window.removeEventListener('pointerdown', onGesture);
          window.removeEventListener('keydown', onGesture);
          cleanupListeners = null;
        };
      }
    };

    void tryStart();
    return () => {
      cancelled = true;
      cleanupListeners?.();
    };
  }, [ambientShouldPlay, ambientAudio, appAudioSettings.ambientVolume]);

  // Trigger American English Builder welcome voice on Builder entry or first user gesture (Safari/iOS autoplay safe)
  const triggerWelcomeIntro = useCallback(
    async (force = false) => {
      if (!force && !appAudioSettings.startupSoundEnabled) return;
      if (!force && welcomeTriggeredRef.current) return;
      const ok = playBuilderWelcomeVoice({ force, withChime: true });
      if (ok && !force) {
        welcomeTriggeredRef.current = true;
      }
    },
    [appAudioSettings.startupSoundEnabled]
  );

  useEffect(() => {
    if (!initialSelectedBlockType) return;
    setSelectedBlockType(initialSelectedBlockType);
    const meta = CATALOG_ITEMS.find((item) => item.type === initialSelectedBlockType);
    if (meta) {
      setCatalogFocusRequest((prev) => ({
        seq: (prev?.seq ?? 0) + 1,
        category: meta.category,
        subGroup: meta.subGroup ?? 'All',
        openLibrary: false,
        searchQuery: '',
      }));
    }
  }, [initialSelectedBlockType]);

  useEffect(() => {
    if (isAutostart || !appAudioSettings.startupSoundEnabled || welcomeTriggeredRef.current) {
      return undefined;
    }
    if (wasBuilderVoiceRecentlySpoken(2800)) {
      welcomeTriggeredRef.current = true;
      return undefined;
    }

    const onFirstInteraction = () => {
      if (modeRef.current !== 'builder') return;
      void triggerWelcomeIntro(false).then(() => {
        if (welcomeTriggeredRef.current) {
          window.removeEventListener('pointerdown', onFirstInteraction);
          window.removeEventListener('keydown', onFirstInteraction);
        }
      });
    };

    window.addEventListener('pointerdown', onFirstInteraction, { passive: true });
    window.addEventListener('keydown', onFirstInteraction, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstInteraction);
      window.removeEventListener('keydown', onFirstInteraction);
    };
  }, [isAutostart, appAudioSettings.startupSoundEnabled, triggerWelcomeIntro]);

  const handleToggleAmbientMusic = useCallback(() => {
    setAppAudioSettings((prev) => {
      const nextEnabled = !prev.ambientMusicEnabled;
      if (nextEnabled) {
        void ambientAudio.start(prev.ambientVolume);
      } else {
        ambientAudio.stop(350);
      }
      return { ...prev, ambientMusicEnabled: nextEnabled };
    });
  }, [ambientAudio]);

  const handleChangeAmbientVolume = useCallback(
    (vol: number) => {
      const clamped = clampAmbientVolume(vol);
      ambientAudio.setVolume(clamped);
      setAppAudioSettings((prev) => ({ ...prev, ambientVolume: clamped }));
    },
    [ambientAudio]
  );

  const handleToggleCrowdSfx = useCallback(
    (explicitNext?: boolean) => {
      setAppAudioSettings((prev) => {
        const nextEnabled =
          typeof explicitNext === 'boolean' ? explicitNext : !prev.crowdSfxEnabled;
        crowdAudio.setEnabled(nextEnabled);
        if (nextEnabled) {
          void crowdAudio.unlockAndStart();
        }
        return { ...prev, crowdSfxEnabled: nextEnabled };
      });
    },
    [crowdAudio]
  );

  const handleChangeCrowdSfxVolume = useCallback(
    (vol: number) => {
      const clamped = clampCrowdVolume(vol);
      crowdAudio.setVolume(clamped);
      if (clamped > 0) {
        crowdAudio.setEnabled(true);
        void crowdAudio.unlockAndStart();
      }
      setAppAudioSettings((prev) => ({
        ...prev,
        crowdSfxEnabled: clamped > 0 ? true : prev.crowdSfxEnabled,
        crowdSfxVolume: clamped,
      }));
    },
    [crowdAudio]
  );

  // Keep selectedBlockIds & selectedFxBlockId synchronized with existing blocks
  useEffect(() => {
    const existing = new Set(blocks.map((b) => b.id));
    setSelectedBlockIds((prev) => {
      const next = prev.filter((id) => existing.has(id));
      return next.length === prev.length ? prev : next;
    });
    setSelectedFxBlockId((prev) => (prev && !existing.has(prev) ? null : prev));
  }, [blocks]);

  const sendToDisplayIfController = useCallback((msg: DualSyncMessage) => {
    if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
      peerManagerRef.current?.send(msg);
    }
  }, []);

  const handleTogglePower = useCallback(() => {
    if (reactCommitTimerRef.current) {
      window.clearTimeout(reactCommitTimerRef.current);
      reactCommitTimerRef.current = null;
    }
    const nextPower = !liveConsoleRef.current.masterPower;
    const nextState: ConsoleState = {
      ...liveConsoleRef.current,
      masterPower: nextPower,
    };
    liveConsoleRef.current = nextState;
    setConsoleState(nextState);
    sendToDisplayIfController({
      type: 'CONSOLE_PATCH',
      patch: { masterPower: nextPower },
    });
  }, [sendToDisplayIfController]);

  const mergeConsolePatchSafe = useCallback(
    (prev: ConsoleState, patch: Partial<ConsoleState>): ConsoleState => {
      const clean: Partial<ConsoleState> = {};
      for (const [k, v] of Object.entries(patch) as [keyof ConsoleState, ConsoleState[keyof ConsoleState]][]) {
        if (v !== undefined) {
          (clean as Record<string, unknown>)[k as string] = v;
        }
      }
      return {
        ...prev,
        ...clean,
        activeGroups: clean.activeGroups
          ? { ...prev.activeGroups, ...clean.activeGroups }
          : prev.activeGroups,
        dmxGroups: clean.dmxGroups
          ? { ...prev.dmxGroups, ...clean.dmxGroups }
          : prev.dmxGroups,
      };
    },
    []
  );

  const handleLiveConsoleChange = useCallback(
    (patch: Partial<ConsoleState>) => {
      liveConsoleRef.current = mergeConsolePatchSafe(liveConsoleRef.current, patch);

      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        livePatchQueueRef.current = { ...livePatchQueueRef.current, ...patch };
        const now = performance.now();
        const elapsed = now - lastPeerSentAtRef.current;
        if (elapsed >= 28) {
          if (peerSyncTimerRef.current) {
            window.clearTimeout(peerSyncTimerRef.current);
            peerSyncTimerRef.current = null;
          }
          const queued = livePatchQueueRef.current;
          livePatchQueueRef.current = {};
          lastPeerSentAtRef.current = now;
          peerManagerRef.current?.send({ type: 'CONSOLE_PATCH', patch: queued });
        } else if (!peerSyncTimerRef.current) {
          peerSyncTimerRef.current = window.setTimeout(() => {
            peerSyncTimerRef.current = null;
            const queued = livePatchQueueRef.current;
            livePatchQueueRef.current = {};
            lastPeerSentAtRef.current = performance.now();
            if (Object.keys(queued).length > 0) {
              sendToDisplayIfController({ type: 'CONSOLE_PATCH', patch: queued });
            }
          }, Math.max(8, 28 - elapsed));
        }
      }

      if (!reactCommitTimerRef.current) {
        reactCommitTimerRef.current = window.setTimeout(() => {
          reactCommitTimerRef.current = null;
          setConsoleState(liveConsoleRef.current);
        }, 80);
      }
    },
    [mergeConsolePatchSafe, sendToDisplayIfController]
  );

  const handleChangeConsole = useCallback(
    (patch: Partial<ConsoleState>) => {
      if (reactCommitTimerRef.current) {
        window.clearTimeout(reactCommitTimerRef.current);
        reactCommitTimerRef.current = null;
      }
      if (peerSyncTimerRef.current) {
        window.clearTimeout(peerSyncTimerRef.current);
        peerSyncTimerRef.current = null;
      }
      const prevFwSeq = liveConsoleRef.current.fireworksSeq ?? 0;
      const nextState: ConsoleState = mergeConsolePatchSafe(liveConsoleRef.current, patch);
      liveConsoleRef.current = nextState;
      setConsoleState(nextState);

      if (
        patch.fireworksSeq !== undefined &&
        patch.fireworksSeq > prevFwSeq
      ) {
        if (countFireworkLaunchers(blocksRef.current) === 0) {
          setNoLauncherPromptOpen(true);
        } else {
          setNoLauncherPromptOpen(false);
        }
      }

      const combinedPatch = { ...livePatchQueueRef.current, ...patch };
      livePatchQueueRef.current = {};
      lastPeerSentAtRef.current = performance.now();
      sendToDisplayIfController({ type: 'CONSOLE_PATCH', patch: combinedPatch });
    },
    [mergeConsolePatchSafe, sendToDisplayIfController]
  );

  const handleJumpToFireworksCatalog = useCallback(() => {
    const enteringBuilder = modeRef.current !== 'builder';
    setNoLauncherPromptOpen(false);
    setMode('builder');
    setEraserMode(false);
    setSelectMode(false);
    setSelectedBlockType('pyro_mortar_rack');
    setCatalogFocusRequest((prev) => ({
      seq: (prev?.seq ?? 0) + 1,
      category: 'Lighting & FX',
      subGroup: 'Fireworks & Pyro',
      openLibrary: true,
      searchQuery: '',
    }));
    handleChangeConsole({ calibrationPreview: false });
    if (enteringBuilder && appAudioSettings.startupSoundEnabled) {
      playBuilderWelcomeVoice({ force: true, withChime: false });
    }
  }, [appAudioSettings.startupSoundEnabled, handleChangeConsole]);

  const handleChangeMode = useCallback(
    (rawNextMode: AppMode) => {
      const nextMode = normalizeAppMode(rawNextMode);
      const enteringBuilder = nextMode === 'builder' && modeRef.current !== 'builder';
      setMode(nextMode);
      if (nextMode !== 'builder') {
        setEraserMode(false);
        setSelectMode(false);
        setRfxWindowOpen(false);
        setSelectedFxBlockId(null);
        handleChangeConsole({ calibrationPreview: false });
      }
      if (nextMode === 'console') {
        window.scrollTo(0, 0);
        enterLiveScreenMode();
      } else {
        exitLiveScreenMode();
      }
      if (enteringBuilder && appAudioSettings.startupSoundEnabled) {
        playBuilderWelcomeVoice({ force: true, withChime: false });
      }
    },
    [appAudioSettings.startupSoundEnabled, handleChangeConsole]
  );

  const handleCloseRfxWindow = useCallback(() => {
    setRfxWindowOpen(false);
    setSelectedFxBlockId(null);
    handleChangeConsole({ calibrationPreview: false });
  }, [handleChangeConsole]);

  const handleToggleRfxWindow = useCallback(
    (explicitBlockId?: string) => {
      const selectedFallback =
        selectedBlockIdsRef.current
          .map((id) => blocksRef.current.find((b) => b.id === id))
          .find((b) => b && isRfxConfigurableType(b.type))?.id ?? selectedBlockIdsRef.current[0];
      const targetId = explicitBlockId ?? activeAnchorBlockId ?? selectedFallback;
      if (!targetId) return;
      if (explicitBlockId && explicitBlockId !== activeAnchorBlockId) {
        setActiveAnchorBlockId(explicitBlockId);
        setSelectedFxBlockId(explicitBlockId);
        setRfxWindowOpen(true);
        handleChangeConsole({ calibrationPreview: true });
        return;
      }
      setRfxWindowOpen((prev) => {
        const next = !prev;
        setSelectedFxBlockId(next ? targetId : null);
        handleChangeConsole({ calibrationPreview: next });
        return next;
      });
    },
    [activeAnchorBlockId, handleChangeConsole]
  );

  const handleSelectAnchorBlock = useCallback(
    (id: string | null) => {
      setActiveAnchorBlockId(id);
      if (!id) {
        setRfxWindowOpen(false);
        setSelectedFxBlockId(null);
        handleChangeConsole({ calibrationPreview: false });
      } else if (rfxWindowOpen) {
        setSelectedFxBlockId(id);
      }
    },
    [rfxWindowOpen, handleChangeConsole]
  );

  const handleSelectCameraPreset = useCallback(
    (id: CameraPresetId) => {
      const nextSeq = (liveConsoleRef.current.camPresetSeq ?? 0) + 1;
      setActiveCamPreset(id);
      setCameraPresetRequest((prev) => ({ id, seq: Math.max(nextSeq, (prev?.seq ?? 0) + 1) }));
      handleChangeConsole({
        cinemaOrbit: false,
        activeCamPreset: id,
        camPresetSeq: nextSeq,
      });
      sendToDisplayIfController({ type: 'CAMERA_PRESET', preset: id, seq: nextSeq });
    },
    [handleChangeConsole, sendToDisplayIfController]
  );

  const handleToggleCinemaOrbit = useCallback(() => {
    const next = !consoleStateRef.current.cinemaOrbit;
    handleChangeConsole({ cinemaOrbit: next });
  }, [handleChangeConsole]);

  const handleChangeCinemaPath = useCallback(
    (nextPath: CinemaPathConfig) => {
      handleChangeConsole({ cinemaPath: normalizeCinemaPath(nextPath) });
    },
    [handleChangeConsole]
  );

  const handleLaunchCinemaFlight = useCallback(() => {
    const path = normalizeCinemaPath(consoleStateRef.current.cinemaPath);
    handleChangeConsole({ cinemaPath: path, cinemaOrbit: true });
    setCamPathModalOpen(false);
    flashStatus('Cinema Flight launched (synced to Stage Display)');
  }, [handleChangeConsole, flashStatus]);

  const handleStopCinemaFlight = useCallback(() => {
    handleChangeConsole({ cinemaOrbit: false });
    flashStatus('Cinema Flight stopped');
  }, [handleChangeConsole, flashStatus]);

  const handleUpdateBlockCalibration = useCallback(
    (blockId: string, patch: Partial<FixtureCalibration>) => {
      setBlocks((prev) => {
        const mirrorEnabled = Boolean(consoleStateRef.current.mirrorRigEditing);
        const mirrorAxisEdit =
          mirrorEnabled && (patch.panOffset !== undefined || patch.tiltOffset !== undefined);
        const selected = mirrorAxisEdit ? prev.find((b) => b.id === blockId) ?? null : null;
        const mirroredIds =
          selected && mirrorAxisEdit ? new Set(findMirroredBlockIds(selected, prev)) : null;

        const nextBlocks = prev.map((b) => {
          if (b.id === blockId) {
            return {
              ...b,
              calibration: {
                ...(b.calibration ?? {}),
                ...patch,
              },
            };
          }
          if (mirroredIds && mirroredIds.has(b.id)) {
            const mirrorPatch: Partial<FixtureCalibration> = {};
            if (patch.panOffset !== undefined) mirrorPatch.panOffset = -patch.panOffset;
            if (patch.tiltOffset !== undefined) mirrorPatch.tiltOffset = patch.tiltOffset;
            if (patch.beamThickness !== undefined) mirrorPatch.beamThickness = patch.beamThickness;
            return {
              ...b,
              calibration: {
                ...(b.calibration ?? {}),
                ...mirrorPatch,
              },
            };
          }
          return b;
        });
        sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
        return nextBlocks;
      });
    },
    [sendToDisplayIfController]
  );

  const handleUpdateBlockFxConfig = useCallback(
    (blockId: string, patch: Partial<PieceFxConfig> | undefined) => {
      setBlocks((prev) => {
        const nextBlocks = prev.map((b) => {
          if (b.id !== blockId) return b;
          if (patch === undefined) {
            const rest = { ...b };
            delete rest.fxConfig;
            return rest;
          }
          return {
            ...b,
            fxConfig: {
              ...(b.fxConfig ?? {}),
              ...patch,
            },
          };
        });
        sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
        return nextBlocks;
      });
    },
    [sendToDisplayIfController]
  );

  const handleBatchUpdateBlockFxConfig = useCallback(
    (blockIds: string[], patch: Partial<PieceFxConfig> | undefined) => {
      if (blockIds.length === 0) return;
      const targetSet = new Set(blockIds);
      setBlocks((prev) => {
        const nextBlocks = prev.map((b) => {
          if (!targetSet.has(b.id)) return b;
          if (patch === undefined) {
            const rest = { ...b };
            delete rest.fxConfig;
            return rest;
          }
          return {
            ...b,
            fxConfig: {
              ...(b.fxConfig ?? {}),
              ...patch,
            },
          };
        });
        sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
        return nextBlocks;
      });
    },
    [sendToDisplayIfController]
  );

  const handleBatchUpdateBlockCalibrations = useCallback(
    (updates: Record<string, Partial<FixtureCalibration>>) => {
      const ids = Object.keys(updates);
      if (ids.length === 0) return;
      setBlocks((prev) => {
        const nextBlocks = prev.map((b) => {
          const patch = updates[b.id];
          if (!patch) return b;
          return {
            ...b,
            calibration: {
              ...(b.calibration ?? {}),
              ...patch,
            },
          };
        });
        sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
        return nextBlocks;
      });
    },
    [sendToDisplayIfController]
  );

  const handleUpdateModelCalibration = useCallback(
    (type: BlockType, patch: Partial<FixtureCalibration>) => {
      const current = consoleStateRef.current.modelCalibrations ?? {};
      const nextMap = {
        ...current,
        [type]: {
          ...(current[type] ?? {}),
          ...patch,
        },
      };
      handleChangeConsole({ modelCalibrations: nextMap });
    },
    [handleChangeConsole]
  );

  const persistCues = useCallback((nextCues: CueSnapshot[]) => {
    try {
      localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(nextCues));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const handleSaveCue = useCallback(
    (slotId: number, name: string, fadeSec?: number) => {
      const snap = captureCueSnapshot(
        slotId,
        name,
        consoleStateRef.current,
        fadeSec ?? cueFadeSec
      );
      const exists = consoleStateRef.current.savedCues.some((c) => c.id === slotId);
      const nextCues = exists
        ? consoleStateRef.current.savedCues.map((c) => (c.id === slotId ? snap : c))
        : [...consoleStateRef.current.savedCues, snap];
      persistCues(nextCues);
      handleChangeConsole({
        savedCues: nextCues,
        activeCueId: slotId,
      });
      flashStatus(`Saved ${snap.name}`);
    },
    [cueFadeSec, handleChangeConsole, flashStatus, persistCues]
  );

  const handleAddCue = useCallback(
    (name: string, fadeSec: number) => {
      const curr = consoleStateRef.current.savedCues;
      const nextId = curr.reduce((max, c) => Math.max(max, c.id), 0) + 1;
      const snap = captureCueSnapshot(nextId, name, consoleStateRef.current, fadeSec);
      const nextCues = [...curr, snap];
      persistCues(nextCues);
      handleChangeConsole({
        savedCues: nextCues,
        activeCueId: nextId,
      });
      flashStatus(`Added ${snap.name}`);
    },
    [handleChangeConsole, flashStatus, persistCues]
  );

  const handleReplaceCues = useCallback(
    (nextCues: CueSnapshot[], nextDefaultFadeSec?: number) => {
      persistCues(nextCues);
      if (typeof nextDefaultFadeSec === 'number' && Number.isFinite(nextDefaultFadeSec)) {
        setCueFadeSec(nextDefaultFadeSec);
      }
      const stillExists = nextCues.some(
        (c) => c.id === consoleStateRef.current.activeCueId && c.occupied
      );
      handleChangeConsole({
        savedCues: nextCues,
        activeCueId: stillExists ? consoleStateRef.current.activeCueId : null,
      });
    },
    [handleChangeConsole, persistCues]
  );

  const handleLoadCue = useCallback(
    (cue: CueSnapshot) => {
      if (!cue.occupied) return;
      if (cueFadeRafRef.current !== null) {
        cancelAnimationFrame(cueFadeRafRef.current);
        cueFadeRafRef.current = null;
      }
      const targetPatch = applyCueToConsolePatch(cue);
      const effectiveFade =
        typeof cue.fadeSec === 'number' && Number.isFinite(cue.fadeSec)
          ? Math.max(0, cue.fadeSec)
          : cueFadeSec;
      if (effectiveFade <= 0.01) {
        handleChangeConsole(targetPatch);
        flashStatus(`Loaded ${cue.name}`);
        return;
      }
      const fromSnapshot: ConsoleState = { ...consoleStateRef.current };
      const durationMs = effectiveFade * 1000;
      const startedAt = performance.now();
      let discreteApplied = false;

      const step = (now: number) => {
        const progress = Math.min(1, (now - startedAt) / durationMs);
        if (progress >= 1) {
          cueFadeRafRef.current = null;
          handleChangeConsole(targetPatch);
          return;
        }
        const partial = interpolateConsoleCrossfade(fromSnapshot, targetPatch, progress);
        if (!discreteApplied && progress >= 0.15) {
          discreteApplied = true;
          handleChangeConsole(partial);
        } else {
          handleLiveConsoleChange(partial);
        }
        cueFadeRafRef.current = requestAnimationFrame(step);
      };
      cueFadeRafRef.current = requestAnimationFrame(step);
      flashStatus(`Fading → ${cue.name} (${effectiveFade}s)`);
    },
    [cueFadeSec, handleChangeConsole, handleLiveConsoleChange, flashStatus]
  );

  const handleGoCueStep = useCallback(
    (dir: 1 | -1) => {
      const occupied = consoleStateRef.current.savedCues.filter((c) => c.occupied);
      if (occupied.length === 0) {
        flashStatus('Save at least one Cue (1–8) first');
        return;
      }
      const currId = consoleStateRef.current.activeCueId;
      const currIdx = occupied.findIndex((c) => c.id === currId);
      const nextIdx =
        currIdx < 0
          ? dir > 0
            ? 0
            : occupied.length - 1
          : (currIdx + dir + occupied.length) % occupied.length;
      handleLoadCue(occupied[nextIdx]);
    },
    [handleLoadCue, flashStatus]
  );

  useEffect(() => {
    return () => {
      if (cueFadeRafRef.current !== null) {
        cancelAnimationFrame(cueFadeRafRef.current);
      }
      for (const timerId of timecodeBurstTimersRef.current) {
        window.clearTimeout(timerId);
      }
      timecodeBurstTimersRef.current = [];
    };
  }, []);

  const handleClearCue = useCallback(
    (slotId: number) => {
      const nextCues = consoleStateRef.current.savedCues.map((c) =>
        c.id === slotId
          ? {
              ...c,
              name: `Cue ${slotId}`,
              occupied: false,
            }
          : c
      );
      try {
        localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(nextCues));
      } catch {
        // ignore storage quota errors
      }
      handleChangeConsole({
        savedCues: nextCues,
        activeCueId:
          consoleStateRef.current.activeCueId === slotId
            ? null
            : consoleStateRef.current.activeCueId,
      });
      flashStatus(`Cleared Cue ${slotId}`);
    },
    [handleChangeConsole, flashStatus]
  );

  const handleChangeStageConfig = useCallback((patch: Partial<StageBlockConfig>) => {
    setStageConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleChangeLedConfig = useCallback(
    (patch: Partial<LedWallConfig>) => {
      setLedConfig((prev) => ({ ...prev, ...patch }));
      if (patch.useMedia !== undefined) {
        setLedMediaState((prev) => ({ ...prev, useMedia: patch.useMedia! }));
      }
      sendToDisplayIfController({ type: 'LED_CONFIG_PATCH', patch });
    },
    [sendToDisplayIfController]
  );

  const handleUploadLedMedia = useCallback(
    async (file: File) => {
      const sizeLabel = formatMediaFileSize(file.size);
      setLedMediaState((prev) => ({
        ...prev,
        loading: true,
        error: null,
      }));
      try {
        vjPeerManagerRef.current?.disconnect();
        const res = await ledMediaManager.loadMediaFile(file);
        setLedConfig((prev) => ({ ...prev, useMedia: true, videoPlaying: true }));
        setLedMediaState({
          kind: res.kind,
          name: res.name,
          sizeBytes: res.sizeBytes,
          useMedia: true,
          loading: false,
          error: null,
        });
        const powerHint = liveConsoleRef.current.masterPower ? '' : ' (turn POWER ON to view)';
        const shortName = res.name.length > 26 ? `${res.name.slice(0, 23)}...` : res.name;
        flashStatus(
          `Loaded ${res.kind}: ${shortName}${sizeLabel ? ` (${sizeLabel})` : ''}${powerHint}`
        );

        // Stream ANY file size to Dual-Screen Stage Display using 256 KB slice chunks (zero size cap)
        if (
          dualRoleRef.current === 'controller' &&
          dualStatusRef.current === 'connected' &&
          peerManagerRef.current
        ) {
          const mimeType = inferVideoMimeType(file);
          const totalChunks = computeMediaChunkCount(file.size, DUAL_MEDIA_CHUNK_BYTES);
          if (totalChunks <= 1) {
            const buffer = await file.arrayBuffer();
            peerManagerRef.current.send({
              type: 'LED_MEDIA_FILE',
              name: file.name,
              mimeType,
              data: buffer,
            });
          } else {
            const transferId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            peerManagerRef.current.send({
              type: 'LED_MEDIA_CHUNK_START',
              transferId,
              name: file.name,
              mimeType,
              totalBytes: file.size,
              totalChunks,
            });
            void (async () => {
              for (let idx = 0; idx < totalChunks; idx++) {
                if (dualStatusRef.current !== 'connected' || !peerManagerRef.current) return;
                const start = idx * DUAL_MEDIA_CHUNK_BYTES;
                const end = Math.min(file.size, start + DUAL_MEDIA_CHUNK_BYTES);
                const chunkBuf = await file.slice(start, end).arrayBuffer();
                peerManagerRef.current.send({
                  type: 'LED_MEDIA_CHUNK',
                  transferId,
                  index: idx,
                  data: chunkBuf,
                });
                if (idx % 8 === 7) {
                  await new Promise((r) => window.setTimeout(r, 12));
                }
              }
              peerManagerRef.current?.send({
                type: 'LED_MEDIA_CHUNK_END',
                transferId,
              });
            })();
          }
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Media load failed.';
        setLedMediaState((prev) => ({
          ...prev,
          loading: false,
          error: msg,
        }));
        flashStatus(msg.slice(0, 64));
      }
    },
    [ledMediaManager, flashStatus]
  );

  const handleClearLedMedia = useCallback(() => {
    vjPeerManagerRef.current?.disconnect();
    ledMediaManager.clearMedia();
    setLedConfig((prev) => ({ ...prev, useMedia: false }));
    setLedMediaState({
      kind: 'none',
      name: '',
      sizeBytes: 0,
      useMedia: false,
      loading: false,
      error: null,
    });
    sendToDisplayIfController({ type: 'LED_MEDIA_CLEAR' });
    flashStatus('LED media cleared — shader active');
  }, [ledMediaManager, sendToDisplayIfController, flashStatus]);

  const handleConnectVjStream = useCallback(
    (rawCode: string) => {
      const code = rawCode.replace(/\D/g, '').slice(0, 4);
      if (code.length !== 4) {
        setVjStreamStatus('error');
        setVjStreamError('Enter a 4-digit VJ App code.');
        return;
      }
      if (liveConsoleRef.current.ledColorPalette !== 'original') {
        liveConsoleRef.current = {
          ...liveConsoleRef.current,
          ledColorPalette: 'original',
        };
        setConsoleState((prev) => ({ ...prev, ledColorPalette: 'original' }));
        sendToDisplayIfController({
          type: 'CONSOLE_PATCH',
          patch: { ledColorPalette: 'original' },
        });
      }
      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        setVjStreamStatus('connecting');
        setVjStreamCode(code);
        setVjStreamError(null);
        peerManagerRef.current?.send({ type: 'VJ_STREAM_CONNECT', code });
        flashStatus(`Linking Stage Display to VJ App #${code}`);
        return;
      }
      vjPeerManagerRef.current?.connect(code);
      flashStatus(`Linking VJ App #${code}…`);
    },
    [flashStatus, sendToDisplayIfController]
  );

  const handleDisconnectVjStream = useCallback(() => {
    if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
      peerManagerRef.current?.send({ type: 'VJ_STREAM_DISCONNECT' });
      setVjStreamStatus('idle');
      setVjStreamCode('');
      setVjStreamError(null);
      setLedConfig((prev) => ({ ...prev, useMedia: false }));
      setLedMediaState((prev) =>
        prev.kind === 'stream'
          ? { kind: 'none', name: '', useMedia: false, error: null }
          : prev
      );
      flashStatus('Disconnected VJ Stream');
      return;
    }
    vjPeerManagerRef.current?.disconnect();
    flashStatus('Disconnected VJ Stream');
  }, [flashStatus]);

  const handleUploadMusic = useCallback(
    async (file: File) => {
      try {
        await audioEngine.unlockContext();
        const isCtrlLinked =
          dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
        audioEngine.setLocalMuted(isCtrlLinked && soundOutputRef.current === 'display');
        const trackName = await audioEngine.loadAudioFile(file);
        setAudioStatus({
          source: 'file',
          isPlaying: true,
          trackName,
          error: null,
        });
        setPlaybackProgress(audioEngine.getPlaybackProgress());
        if (isCtrlLinked) {
          const stream = audioEngine.getOutboundStream();
          if (stream) peerManagerRef.current?.startAudioCall(stream);
        }
        // Decode real waveform peaks in background for the Timecode Show Timeline
        void (async () => {
          try {
            const Ctx =
              window.AudioContext ||
              (window as unknown as { webkitAudioContext?: typeof AudioContext })
                .webkitAudioContext;
            if (!Ctx) return;
            const buf = await file.arrayBuffer();
            const decodeCtx = new Ctx();
            try {
              const decoded = await decodeCtx.decodeAudioData(buf.slice(0));
              const channel = decoded.getChannelData(0);
              setWaveformBars(extractWaveformPeaksFromChannel(channel, 140));
              if (Number.isFinite(decoded.duration) && decoded.duration >= 8) {
                setTimecodeShow((prev) => ({
                  ...prev,
                  durationSec: Math.min(MAX_SHOW_DURATION_SEC, Math.round(decoded.duration)),
                }));
              }
            } finally {
              void decodeCtx.close();
            }
          } catch {
            // Keep synthetic waveform if browser cannot decode codec
          }
        })();
        flashStatus(`Playing: ${trackName.slice(0, 24)}`);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Audio load failed.';
        setAudioStatus({
          source: audioEngine.getSource(),
          isPlaying: audioEngine.getIsPlaying(),
          trackName: audioEngine.getTrackName(),
          error: message,
        });
        flashStatus(message);
      }
    },
    [audioEngine, flashStatus]
  );

  const handleToggleAudioPlayPause = useCallback(() => {
    void audioEngine.unlockContext();
    const isCtrlLinked =
      dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
    audioEngine.setLocalMuted(isCtrlLinked && soundOutputRef.current === 'display');
    const playing = audioEngine.togglePlayPause();
    setAudioStatus({
      source: audioEngine.getSource(),
      isPlaying: playing,
      trackName: audioEngine.getTrackName(),
      error: null,
    });
    if (playing && isCtrlLinked && !peerManagerRef.current?.hasActiveAudioCall()) {
      const stream = audioEngine.getOutboundStream();
      if (stream) peerManagerRef.current?.startAudioCall(stream);
    }
  }, [audioEngine]);

  const handleSeekAudio = useCallback(
    (seconds: number) => {
      const nextTime = audioEngine.seekTo(seconds);
      setPlaybackProgress((prev) => ({ ...prev, currentTime: nextTime }));
    },
    [audioEngine]
  );

  const handleChangeSoundOutput = useCallback(
    (next: ControllerSoundOutput) => {
      setSoundOutput(next);
      void audioEngine.unlockContext();
      const isCtrlLinked =
        dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
      audioEngine.setLocalMuted(isCtrlLinked && next === 'display');
    },
    [audioEngine]
  );

  const handleUnmuteStageAudio = useCallback(() => {
    void audioEngine.unlockContext();
    const el = remoteAudioElRef.current;
    if (el) {
      el.muted = false;
      el.volume = 1;
      if (remoteAudioStreamRef.current && el.srcObject !== remoteAudioStreamRef.current) {
        el.srcObject = remoteAudioStreamRef.current;
      }
      void el.play().catch(() => {});
    }
    setStageAudioUnmuted(true);
    flashStatus('Stage Audio Unmuted');
  }, [audioEngine, flashStatus]);

  const handleStopAudio = useCallback(() => {
    audioEngine.stopAll();
    peerManagerRef.current?.endAudioCall();
    setAudioStatus({
      source: 'none',
      isPlaying: false,
      trackName: '',
      error: null,
    });
    setPlaybackProgress({ currentTime: 0, duration: 0 });
    if (liveConsoleRef.current.autoDjEnabled) {
      handleChangeConsole({ autoDjEnabled: false, autoDjDetectedBpm: 0 });
    }
    flashStatus('Music stopped');
  }, [audioEngine, flashStatus, handleChangeConsole]);

  const handleAutoDjBpmChange = useCallback(
    (bpm: number) => {
      const rounded = Math.round(bpm);
      const now = performance.now();
      if (
        rounded > 0 &&
        rounded !== Math.round(liveConsoleRef.current.autoDjDetectedBpm ?? 0) &&
        now - lastBpmUiCommitAtRef.current >= 300
      ) {
        lastBpmUiCommitAtRef.current = now;
        handleChangeConsole({ autoDjDetectedBpm: rounded });
      }
    },
    [handleChangeConsole]
  );

  const handleAutoDjDrop = useCallback(() => {
    const cur = liveConsoleRef.current;
    if (!cur.autoDjEnabled || cur.autoDjDropMacrosEnabled === false) return;
    const now = Date.now();
    if (now - lastAutoDropAtRef.current < 5000) return;
    lastAutoDropAtRef.current = now;

    if (autoDropStrobeTimerRef.current) window.clearTimeout(autoDropStrobeTimerRef.current);
    if (autoDropReleaseTimerRef.current) window.clearTimeout(autoDropReleaseTimerRef.current);

    handleChangeConsole({
      laserPattern: 'x_beams',
      laserOverdriveHold: true,
      manualStrobeHold: true,
      flamesBurst: true,
      cryoBurst: true,
      fakeoutHold: false,
      masterDimmer: Math.max(cur.masterDimmer, 0.95),
      heavyDropSeq: (cur.heavyDropSeq ?? 0) + 1,
    });

    autoDropStrobeTimerRef.current = window.setTimeout(() => {
      autoDropStrobeTimerRef.current = null;
      handleChangeConsole({ manualStrobeHold: false });
    }, 650);

    autoDropReleaseTimerRef.current = window.setTimeout(() => {
      autoDropReleaseTimerRef.current = null;
      handleChangeConsole({
        laserOverdriveHold: false,
        flamesBurst: false,
        cryoBurst: false,
      });
    }, 1650);
  }, [handleChangeConsole]);

  const handleToggleAutoDj = useCallback(async () => {
    const currentlyEnabled = Boolean(liveConsoleRef.current.autoDjEnabled);
    if (currentlyEnabled) {
      if (autoDropStrobeTimerRef.current) {
        window.clearTimeout(autoDropStrobeTimerRef.current);
        autoDropStrobeTimerRef.current = null;
      }
      if (autoDropReleaseTimerRef.current) {
        window.clearTimeout(autoDropReleaseTimerRef.current);
        autoDropReleaseTimerRef.current = null;
      }
      if (audioEngine.getSource() === 'mic') {
        audioEngine.stopAll();
        peerManagerRef.current?.endAudioCall();
        setAudioStatus({
          source: 'none',
          isPlaying: false,
          trackName: '',
          error: null,
        });
      }
      handleChangeConsole({
        autoDjEnabled: false,
        autoDjDetectedBpm: 0,
        manualStrobeHold: false,
        laserOverdriveHold: false,
        flamesBurst: false,
        cryoBurst: false,
      });
      flashStatus('Auto-DJ Mic Sync OFF');
      return;
    }

    try {
      await audioEngine.unlockContext();
      await audioEngine.startMicrophone();
      const sens =
        liveConsoleRef.current.autoDjSensitivity ??
        liveConsoleRef.current.beatSensitivity ??
        0.65;
      audioEngine.setBeatSensitivity(sens);
      setAudioStatus({
        source: 'mic',
        isPlaying: true,
        trackName: 'Live Microphone Input',
        error: null,
      });
      handleChangeConsole({
        autoDjEnabled: true,
        masterPower: true,
        autoDjDetectedBpm: 0,
      });
      const isCtrlLinked =
        dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected';
      if (isCtrlLinked) {
        const stream = audioEngine.getOutboundStream();
        if (stream) peerManagerRef.current?.startAudioCall(stream);
      }
      flashStatus('AUTO-DJ / MIC SYNC Active — Listening for beats & drops', 3200);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Microphone access denied or unavailable.';
      setAudioStatus((prev) => ({ ...prev, error: msg }));
      handleChangeConsole({ autoDjEnabled: false, autoDjDetectedBpm: 0 });
      flashStatus(`Mic Sync error: ${msg}`, 3600);
    }
  }, [audioEngine, flashStatus, handleChangeConsole]);

  const handleToggleSystemAudio = useCallback(async () => {
    try {
      await audioEngine.unlockContext();
      await audioEngine.startSystemAudio();
      const sens =
        liveConsoleRef.current.autoDjSensitivity ??
        liveConsoleRef.current.beatSensitivity ??
        0.65;
      audioEngine.setBeatSensitivity(sens);
      setAudioStatus({
        source: 'mic',
        isPlaying: true,
        trackName: 'System / Tab Audio Input',
        error: null,
      });
      handleChangeConsole({
        autoDjEnabled: true,
        masterPower: true,
        autoDjDetectedBpm: 0,
      });
      flashStatus('System Audio Sync Active — Analyzing live bands & BPM', 3200);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'System audio capture cancelled or unavailable.';
      setAudioStatus((prev) => ({ ...prev, error: msg }));
      flashStatus(`System Audio error: ${msg}`, 3600);
    }
  }, [audioEngine, flashStatus, handleChangeConsole]);

  const handleEnterClientPreview = useCallback(() => {
    setCueProgrammerOpen(false);
    setStagePlotOpen(false);
    setMidiOpen(false);
    setRecorderOpen(false);
    setTimecodeOpen(false);
    setHudHidden(false);
    setHomeDashboardOpen(false);
    setClientPreviewMode(true);
    handleChangeConsole({ masterPower: true, cinemaOrbit: true });
    flashStatus('Client Preview Mode — Press Esc to exit', 2800);
  }, [flashStatus, handleChangeConsole]);

  const handleExitClientPreview = useCallback(() => {
    setClientPreviewMode(false);
  }, []);

  useEffect(() => {
    const isCtrlLinked = dualRole === 'controller' && dualStatus === 'connected';
    const needsAudioBroadcast =
      isCtrlLinked &&
      audioStatus.isPlaying &&
      Boolean(consoleState.tiltKickSnareHold || consoleState.autoDjEnabled);
    const hasLocalStageLoop =
      dualRole === 'display' ||
      mode !== 'console' ||
      (isMobileViewport && mobilePreviewOpen);
    const needsHeadlessAutoDjLoop =
      Boolean(consoleState.autoDjEnabled) &&
      audioStatus.isPlaying &&
      !hasLocalStageLoop;

    if (!needsAudioBroadcast && !needsHeadlessAutoDjLoop) {
      return undefined;
    }

    let lastTs = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(0.008, (now - lastTs) * 0.001));
      lastTs = now;
      const metrics = audioEngine.getMetrics(dt);
      if (needsAudioBroadcast) {
        peerManagerRef.current?.send({
          type: 'AUDIO_METRICS',
          metrics,
          source: audioStatus.source,
          isPlaying: audioStatus.isPlaying,
          trackName: audioStatus.trackName,
        });
      }
      if (liveConsoleRef.current.autoDjEnabled) {
        if (metrics.detectedBpm && metrics.detectedBpm > 0) {
          handleAutoDjBpmChange(metrics.detectedBpm);
        }
        if (metrics.dropDetected) {
          handleAutoDjDrop();
        }
      }
    }, 33);
    return () => window.clearInterval(timer);
  }, [
    audioEngine,
    audioStatus.isPlaying,
    audioStatus.source,
    audioStatus.trackName,
    consoleState.autoDjEnabled,
    consoleState.tiltKickSnareHold,
    dualRole,
    dualStatus,
    handleAutoDjBpmChange,
    handleAutoDjDrop,
    isMobileViewport,
    mobilePreviewOpen,
    mode,
  ]);

  useEffect(() => {
    const isCtrlLinked = dualRole === 'controller' && dualStatus === 'connected';
    audioEngine.setLocalMuted(isCtrlLinked && soundOutput === 'display');
  }, [audioEngine, dualRole, dualStatus, soundOutput]);

  useEffect(() => {
    if (audioStatus.source !== 'file') {
      setPlaybackProgress({ currentTime: 0, duration: 0 });
      return undefined;
    }
    setPlaybackProgress(audioEngine.getPlaybackProgress());
    const id = window.setInterval(() => {
      setPlaybackProgress(audioEngine.getPlaybackProgress());
    }, 250);
    return () => window.clearInterval(id);
  }, [audioEngine, audioStatus.source, audioStatus.trackName, audioStatus.isPlaying]);

  const handleChangeTrussConfig = useCallback((patch: Partial<TrussConfig>) => {
    setTrussConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleToggleWorkLight = useCallback(() => {
    setWorkLightEnabled((v) => !v);
  }, []);

  const handleToggleSmartSnap = useCallback(() => {
    setSmartSnapEnabled((v) => !v);
  }, []);

  const commitBlocks = useCallback((updater: (prev: VoxelBlock[]) => VoxelBlock[] | null) => {
    setBlocks((prev) => {
      const next = updater(prev);
      if (!next || next === prev) return prev;
      setUndoStack((u) => [...u.slice(-49), prev]);
      setRedoStack([]);
      return next;
    });
  }, []);

  const handleAddBackstageMortars = useCallback(
    (andFire = false) => {
      const spots = computeBackstageMortarPositions(blocksRef.current);
      const added: VoxelBlock[] = spots.map((pos, idx) => ({
        id: `vb-${++blockSeqRef.current}-${Date.now().toString(36)}-${idx}`,
        type: 'pyro_mortar_rack',
        gx: pos.gx,
        gy: pos.gy,
        gz: pos.gz,
        rotY: pos.rotY,
      }));
      commitBlocks((prev) => [...prev, ...added]);
      setNoLauncherPromptOpen(false);
      flashStatus('Added 2 Backstage Fireworks Mortar Racks');
      if (andFire) {
        window.setTimeout(() => {
          handleChangeConsole({
            masterPower: true,
            masterDimmer: Math.max(0.9, liveConsoleRef.current.masterDimmer ?? 0.9),
            fireworksSeq: (liveConsoleRef.current.fireworksSeq ?? 0) + 1,
          });
        }, 75);
      }
    },
    [commitBlocks, flashStatus, handleChangeConsole]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((u) => {
      if (u.length === 0) return u;
      const previous = u[u.length - 1];
      setBlocks((curr) => {
        setRedoStack((r) => [...r.slice(-49), curr]);
        return previous;
      });
      return u.slice(0, -1);
    });
  }, []);

  const handleRedo = useCallback(() => {
    setRedoStack((r) => {
      if (r.length === 0) return r;
      const restored = r[r.length - 1];
      setBlocks((curr) => {
        setUndoStack((u) => [...u.slice(-49), curr]);
        return restored;
      });
      return r.slice(0, -1);
    });
  }, []);

  const handleToggleSelectBlock = useCallback((id: string) => {
    setSelectedBlockIds((prev) => {
      const next = prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id];
      if (dualRoleRef.current === 'display' && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'BUILDER_SELECTION_SYNC',
          selectedBlockIds: next,
        });
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (selectedBlockIds.length === 1) {
      setActiveAnchorBlockId(selectedBlockIds[0]);
    }
  }, [selectedBlockIds]);

  useEffect(() => {
    if (!activeAnchorBlockId) return;
    if (!blocks.some((b) => b.id === activeAnchorBlockId)) {
      setActiveAnchorBlockId(null);
      if (rfxWindowOpen) {
        setRfxWindowOpen(false);
        setSelectedFxBlockId(null);
        handleChangeConsole({ calibrationPreview: false });
      }
    }
  }, [blocks, activeAnchorBlockId, rfxWindowOpen, handleChangeConsole]);

  const handleCanvasSelectFxBlock = useCallback((id: string | null) => {
    setSelectedFxBlockId(id);
    if (id) setActiveAnchorBlockId(id);
    if (dualRoleRef.current === 'display' && dualStatusRef.current === 'connected') {
      peerManagerRef.current?.send({
        type: 'BUILDER_SELECTION_SYNC',
        selectedBlockIds: selectedBlockIdsRef.current,
        selectedFxBlockId: id,
      });
    }
  }, []);

  const handleSelectAll = useCallback(() => {
    setSelectedBlockIds(blocks.map((b) => b.id));
  }, [blocks]);

  const handleDeselectAll = useCallback(() => {
    setSelectedBlockIds([]);
  }, []);

  const handleNudgeGroup = useCallback(
    (dx: number, dy: number, dz: number) => {
      if (selectedBlockIds.length === 0) return;
      const selSet = new Set(selectedBlockIds);
      commitBlocks((prev) => {
        const selected = prev.filter((b) => selSet.has(b.id));
        if (selected.length === 0) return null;

        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const b of selected) {
          if (b.gx < minX) minX = b.gx;
          if (b.gx > maxX) maxX = b.gx;
          if (b.gy < minY) minY = b.gy;
          if (b.gy > maxY) maxY = b.gy;
          if (b.gz < minZ) minZ = b.gz;
          if (b.gz > maxZ) maxZ = b.gz;
        }

        const clampedDx =
          dx < 0
            ? Math.max(dx, -GRID_HALF_EXTENT - minX)
            : dx > 0
            ? Math.min(dx, GRID_HALF_EXTENT - maxX)
            : 0;
        const clampedDy =
          dy < 0 ? Math.max(dy, -minY) : dy > 0 ? Math.min(dy, 42 - maxY) : 0;
        const clampedDz =
          dz < 0
            ? Math.max(dz, -GRID_HALF_EXTENT - minZ)
            : dz > 0
            ? Math.min(dz, GRID_HALF_EXTENT - maxZ)
            : 0;

        if (
          Math.abs(clampedDx) < 1e-5 &&
          Math.abs(clampedDy) < 1e-5 &&
          Math.abs(clampedDz) < 1e-5
        ) {
          return null;
        }

        return prev.map((b) =>
          selSet.has(b.id)
            ? {
                ...b,
                gx: Number((b.gx + clampedDx).toFixed(4)),
                gy: Number((b.gy + clampedDy).toFixed(4)),
                gz: Number((b.gz + clampedDz).toFixed(4)),
              }
            : b
        );
      });
    },
    [commitBlocks, selectedBlockIds]
  );

  const handleRotateGroup90 = useCallback(() => {
    if (selectedBlockIds.length === 0) return;
    const selSet = new Set(selectedBlockIds);
    commitBlocks((prev) => {
      const selected = prev.filter((b) => selSet.has(b.id));
      if (selected.length === 0) return null;

      let minX = Infinity;
      let maxX = -Infinity;
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (const b of selected) {
        if (b.gx < minX) minX = b.gx;
        if (b.gx > maxX) maxX = b.gx;
        if (b.gz < minZ) minZ = b.gz;
        if (b.gz > maxZ) maxZ = b.gz;
      }
      const cx = Math.round(((minX + maxX) / 2) * 2) / 2;
      const cz = Math.round(((minZ + maxZ) / 2) * 2) / 2;

      const rotated = selected.map((b) => {
        const relX = b.gx - cx;
        const relZ = b.gz - cz;
        return {
          ...b,
          gx: Number((cx + relZ).toFixed(4)),
          gz: Number((cz - relX).toFixed(4)),
          rotY: (b.rotY + Math.PI / 2) % (Math.PI * 2),
        };
      });

      let rMinX = Infinity;
      let rMaxX = -Infinity;
      let rMinZ = Infinity;
      let rMaxZ = -Infinity;
      for (const b of rotated) {
        if (b.gx < rMinX) rMinX = b.gx;
        if (b.gx > rMaxX) rMaxX = b.gx;
        if (b.gz < rMinZ) rMinZ = b.gz;
        if (b.gz > rMaxZ) rMaxZ = b.gz;
      }
      const shiftX =
        rMinX < -GRID_HALF_EXTENT
          ? -GRID_HALF_EXTENT - rMinX
          : rMaxX > GRID_HALF_EXTENT
          ? GRID_HALF_EXTENT - rMaxX
          : 0;
      const shiftZ =
        rMinZ < -GRID_HALF_EXTENT
          ? -GRID_HALF_EXTENT - rMinZ
          : rMaxZ > GRID_HALF_EXTENT
          ? GRID_HALF_EXTENT - rMaxZ
          : 0;
      const byId = new Map(
        rotated.map((b) => [
          b.id,
          {
            ...b,
            gx: Number((b.gx + shiftX).toFixed(4)),
            gz: Number((b.gz + shiftZ).toFixed(4)),
          },
        ])
      );

      return prev.map((b) => byId.get(b.id) ?? b);
    });
    flashStatus(`Rotated ${selectedBlockIds.length} item${selectedBlockIds.length > 1 ? 's' : ''} 90°`);
  }, [commitBlocks, selectedBlockIds, flashStatus]);

  const handleRotateGroupAxis = useCallback(
    (axis: 'x' | 'y' | 'z', deltaRad: number) => {
      if (selectedBlockIds.length === 0 || Math.abs(deltaRad) < 1e-6) return;
      const selSet = new Set(selectedBlockIds);
      const axisVec =
        axis === 'x'
          ? new Vector3(1, 0, 0)
          : axis === 'y'
          ? new Vector3(0, 1, 0)
          : new Vector3(0, 0, 1);
      const deltaQuat = new Quaternion().setFromAxisAngle(axisVec, deltaRad);

      commitBlocks((prev) => {
        const selected = prev.filter((b) => selSet.has(b.id));
        if (selected.length === 0) return null;

        let cx = 0;
        let cy = 0;
        let cz = 0;
        for (const b of selected) {
          cx += b.gx;
          cy += b.gy;
          cz += b.gz;
        }
        cx /= selected.length;
        cy /= selected.length;
        cz /= selected.length;

        const qBlock = new Quaternion();
        const euler = new Euler(0, 0, 0, 'YXZ');
        const rel = new Vector3();

        const rotated = selected.map((b) => {
          rel.set(b.gx - cx, b.gy - cy, b.gz - cz).applyQuaternion(deltaQuat);
          euler.set(b.rotX ?? 0, b.rotY, b.rotZ ?? 0, 'YXZ');
          qBlock.setFromEuler(euler).premultiply(deltaQuat);
          euler.setFromQuaternion(qBlock, 'YXZ');

          const rx = Math.round(euler.x * 10000) / 10000;
          const ry = Math.round(euler.y * 10000) / 10000;
          const rz = Math.round(euler.z * 10000) / 10000;
          const next: VoxelBlock = {
            ...b,
            gx: Number((cx + rel.x).toFixed(4)),
            gy: Number((cy + rel.y).toFixed(4)),
            gz: Number((cz + rel.z).toFixed(4)),
            rotY: ry,
          };
          if (Math.abs(rx) > 0.0005) next.rotX = rx;
          else delete next.rotX;
          if (Math.abs(rz) > 0.0005) next.rotZ = rz;
          else delete next.rotZ;
          return next;
        });

        let rMinX = Infinity;
        let rMaxX = -Infinity;
        let rMinY = Infinity;
        let rMinZ = Infinity;
        let rMaxZ = -Infinity;
        for (const b of rotated) {
          if (b.gx < rMinX) rMinX = b.gx;
          if (b.gx > rMaxX) rMaxX = b.gx;
          if (b.gy < rMinY) rMinY = b.gy;
          if (b.gz < rMinZ) rMinZ = b.gz;
          if (b.gz > rMaxZ) rMaxZ = b.gz;
        }
        const shiftX =
          rMinX < -GRID_HALF_EXTENT
            ? -GRID_HALF_EXTENT - rMinX
            : rMaxX > GRID_HALF_EXTENT
            ? GRID_HALF_EXTENT - rMaxX
            : 0;
        const shiftY = rMinY < 0 ? -rMinY : 0;
        const shiftZ =
          rMinZ < -GRID_HALF_EXTENT
            ? -GRID_HALF_EXTENT - rMinZ
            : rMaxZ > GRID_HALF_EXTENT
            ? GRID_HALF_EXTENT - rMaxZ
            : 0;

        const byId = new Map(
          rotated.map((b) => [
            b.id,
            {
              ...b,
              gx: Number((b.gx + shiftX).toFixed(4)),
              gy: Number(Math.max(0, b.gy + shiftY).toFixed(4)),
              gz: Number((b.gz + shiftZ).toFixed(4)),
            },
          ])
        );
        return prev.map((b) => byId.get(b.id) ?? b);
      });
    },
    [commitBlocks, selectedBlockIds]
  );

  const handleSetSelectedRotation = useCallback(
    (rotX: number, rotY: number, rotZ: number) => {
      if (selectedBlockIds.length === 0) return;
      const selSet = new Set(selectedBlockIds);
      const rx = Math.round(rotX * 10000) / 10000;
      const ry = Math.round(rotY * 10000) / 10000;
      const rz = Math.round(rotZ * 10000) / 10000;
      commitBlocks((prev) => {
        let changed = false;
        const next = prev.map((b) => {
          if (!selSet.has(b.id)) return b;
          const prevRx = b.rotX ?? 0;
          const prevRz = b.rotZ ?? 0;
          if (
            Math.abs(prevRx - rx) < 0.0005 &&
            Math.abs(b.rotY - ry) < 0.0005 &&
            Math.abs(prevRz - rz) < 0.0005
          ) {
            return b;
          }
          changed = true;
          const updated: VoxelBlock = { ...b, rotY: ry };
          if (Math.abs(rx) > 0.0005) updated.rotX = rx;
          else delete updated.rotX;
          if (Math.abs(rz) > 0.0005) updated.rotZ = rz;
          else delete updated.rotZ;
          return updated;
        });
        return changed ? next : null;
      });
    },
    [commitBlocks, selectedBlockIds]
  );

  const handleDuplicateGroup = useCallback(() => {
    if (selectedBlockIds.length === 0) return;
    const selSet = new Set(selectedBlockIds);
    const createdIds: string[] = [];

    commitBlocks((prev) => {
      const selected = prev.filter((b) => selSet.has(b.id));
      if (selected.length === 0) return null;

      let maxX = -Infinity;
      let minX = Infinity;
      for (const b of selected) {
        if (b.gx > maxX) maxX = b.gx;
        if (b.gx < minX) minX = b.gx;
      }
      const offX =
        maxX + 1 <= GRID_HALF_EXTENT ? 1 : minX - 1 >= -GRID_HALF_EXTENT ? -1 : 0;
      const offZ = offX === 0 ? 1 : 0;

      const clones = selected.map((b) => {
        const newId = `vb-${++blockSeqRef.current}-${Date.now().toString(36)}`;
        createdIds.push(newId);
        return {
          ...b,
          id: newId,
          gx: Number((b.gx + offX).toFixed(4)),
          gz: Number((b.gz + offZ).toFixed(4)),
        };
      });

      return [...prev, ...clones];
    });

    if (createdIds.length > 0) {
      setSelectedBlockIds(createdIds);
      flashStatus(`Duplicated ${createdIds.length} item${createdIds.length > 1 ? 's' : ''}`);
    }
  }, [commitBlocks, selectedBlockIds, flashStatus]);

  const handleDeleteSelected = useCallback(() => {
    if (selectedBlockIds.length === 0) return;
    const count = selectedBlockIds.length;
    const selSet = new Set(selectedBlockIds);
    commitBlocks((prev) => {
      const filtered = prev.filter((b) => !selSet.has(b.id));
      return filtered.length === prev.length ? null : filtered;
    });
    setSelectedBlockIds([]);
    flashStatus(`Deleted ${count} item${count > 1 ? 's' : ''}`);
  }, [commitBlocks, selectedBlockIds, flashStatus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTextTarget = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );

      if (e.key === 'Escape' && clientPreviewMode) {
        e.preventDefault();
        setClientPreviewMode(false);
        return;
      }

      if (
        e.code === 'Space' &&
        !e.repeat &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isTextTarget &&
        target?.tagName !== 'BUTTON' &&
        dualRole !== 'display' &&
        !timecodeOpen &&
        !stagePlotOpen &&
        !midiOpenRef.current &&
        !recorderOpenRef.current
      ) {
        e.preventDefault();
        handleGoCueStep(1);
        return;
      }

      if (
        clientPreviewMode ||
        timecodeOpen ||
        cueProgrammerOpen ||
        stagePlotOpen ||
        midiOpenRef.current ||
        recorderOpenRef.current ||
        mode !== 'builder'
      ) {
        return;
      }
      if (isTextTarget) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        handleRedo();
      } else if (e.key === 'Escape' && selectedBlockIds.length > 0) {
        setSelectedBlockIds([]);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedBlockIds.length > 0) {
        e.preventDefault();
        handleDeleteSelected();
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setHudHidden((prev) => !prev);
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleChangeConsole({
          masterPower: true,
          fireworksSeq: (consoleStateRef.current.fireworksSeq ?? 0) + 1,
        });
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setMirrorBuild((prev) => {
          const next = !prev;
          flashStatus(next ? 'Mirror Build L↔R ON' : 'Mirror Build OFF');
          return next;
        });
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        setGizmoEnabled((prev) => {
          const next = !prev;
          flashStatus(next ? '3D Transform Gizmo ON' : '3D Transform Gizmo OFF');
          return next;
        });
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setGizmoEnabled(true);
        setGizmoMode('translate');
        flashStatus('Gizmo Mode: Move (Translate)');
      } else if (!mod && !e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setGizmoEnabled(true);
        setGizmoMode('rotate');
        flashStatus('Gizmo Mode: Rotate 3D (X/Y/Z)');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    mode,
    clientPreviewMode,
    timecodeOpen,
    cueProgrammerOpen,
    stagePlotOpen,
    dualRole,
    handleGoCueStep,
    handleUndo,
    handleRedo,
    selectedBlockIds.length,
    handleDeleteSelected,
    handleChangeConsole,
    flashStatus,
  ]);

  const handlePlaceBlock = useCallback(
    (
      gx: number,
      gy: number,
      gz: number,
      rotX = buildRotX,
      rotY = buildRotY,
      rotZ = buildRotZ
    ) => {
      const occupiedNow = blocksRef.current.some(
        (b) =>
          Math.abs(b.gx - gx) < 0.06 &&
          Math.abs(b.gy - gy) < 0.06 &&
          Math.abs(b.gz - gz) < 0.06
      );
      if (occupiedNow) return;

      const id = `vb-${++blockSeqRef.current}-${Date.now().toString(36)}`;
      const nextBlock: VoxelBlock = {
        id,
        type: selectedBlockType,
        gx,
        gy,
        gz,
        rotY,
        ...(Math.abs(rotX) > 0.001 ? { rotX } : {}),
        ...(Math.abs(rotZ) > 0.001 ? { rotZ } : {}),
        ...(selectedBlockType === 'stage_block'
          ? {
              shape: stageConfig.shape,
              scaleW: stageConfig.scaleW,
              scaleH: stageConfig.scaleH,
            }
          : {}),
        ...(selectedBlockType === 'led_wall'
          ? {
              ledW: ledConfig.width,
              ledH: ledConfig.height,
            }
          : {}),
        ...(selectedBlockType === 'truss_horizontal'
          ? {
              trussLen: trussConfig.spanLength,
            }
          : {}),
        ...(selectedBlockType === 'truss_gable' || selectedBlockType === 'truss_pyramid_roof'
          ? {
              whiteCanopy: trussConfig.whiteCanopy,
            }
          : {}),
        ...(selectedBlockType === 'custom_glb_prop' && activeGlbId
          ? {
              customAssetId: activeGlbId,
            }
          : {}),
      };

      commitBlocks((prev) => {
        const occupied = prev.some(
          (b) =>
            Math.abs(b.gx - gx) < 0.06 &&
            Math.abs(b.gy - gy) < 0.06 &&
            Math.abs(b.gz - gz) < 0.06
        );
        if (occupied) return null;
        const additions: VoxelBlock[] = [nextBlock];
        if (mirrorBuild) {
          const mirrored = computeMirroredPlacement({ gx, gy, gz, rotX, rotY, rotZ });
          if (mirrored) {
            const mirrorOccupied = prev.some(
              (b) =>
                Math.abs(b.gx - mirrored.gx) < 0.06 &&
                Math.abs(b.gy - mirrored.gy) < 0.06 &&
                Math.abs(b.gz - mirrored.gz) < 0.06
            );
            if (!mirrorOccupied) {
              additions.push({
                ...nextBlock,
                id: `vb-${++blockSeqRef.current}-${Date.now().toString(36)}`,
                gx: mirrored.gx,
                gy: mirrored.gy,
                gz: mirrored.gz,
                rotY: mirrored.rotY,
                ...(Math.abs(mirrored.rotX) > 0.001 ? { rotX: mirrored.rotX } : {}),
                ...(Math.abs(mirrored.rotZ) > 0.001 ? { rotZ: mirrored.rotZ } : {}),
              });
            }
          }
        }
        return [...prev, ...additions];
      });

      setActiveAnchorBlockId(id);
      if (rfxWindowOpen) {
        if (isRfxConfigurableType(selectedBlockType)) {
          setSelectedFxBlockId(id);
        } else {
          setRfxWindowOpen(false);
          setSelectedFxBlockId(null);
          handleChangeConsole({ calibrationPreview: false });
        }
      }

      if (isControlSystemType(selectedBlockType)) {
        const preset = CONTROL_HUB_PRESETS[selectedBlockType];
        flashStatus(`Added ${preset.title} — Console Preset Unlocked`);
      } else if (selectedBlockType === 'madrix_pixel_ctrl') {
        flashStatus('Madrix Art-Net Controller Active — Sequential Pixel Chases Boosted');
      }
    },
    [
      commitBlocks,
      selectedBlockType,
      buildRotX,
      buildRotY,
      buildRotZ,
      stageConfig,
      ledConfig,
      trussConfig,
      activeGlbId,
      mirrorBuild,
      rfxWindowOpen,
      handleChangeConsole,
      flashStatus,
    ]
  );

  const handleArrayRepeatBlock = useCallback(
    (sourceId: string, direction: RepeatDirection, count: number) => {
      const source = blocksRef.current.find((b) => b.id === sourceId);
      if (!source) return;
      const dims = getBlockDimensions(
        source.type,
        stageConfigRef.current,
        ledConfigRef.current,
        trussConfigRef.current
      );
      let addedCount = 0;
      commitBlocks((prev) => {
        const src = prev.find((b) => b.id === sourceId);
        if (!src) return null;
        const stamp = Date.now().toString(36);
        const additions = computeRepeatedBlockPlacements({
          source: src,
          direction,
          count,
          dims,
          existingBlocks: prev,
          createId: (idx) => `vb-${++blockSeqRef.current}-${stamp}-${idx}`,
        });
        if (additions.length === 0) return null;
        addedCount = additions.length;
        return [...prev, ...additions];
      });
      if (addedCount > 0) {
        flashStatus(`Added ${addedCount} ${addedCount === 1 ? 'copy' : 'copies'} (${addedCount + 1} total)`);
      } else {
        flashStatus('Space blocked or height/grid limit reached');
      }
    },
    [commitBlocks, flashStatus]
  );

  const handleApplyRfxToSameType = useCallback(
    (source: VoxelBlock) => {
      let updatedCount = 0;
      const nextBlocks = blocksRef.current.map((b) => {
        if (b.type !== source.type) return b;
        updatedCount++;
        if (b.id === source.id) return b;
        const next: VoxelBlock = { ...b };
        if (source.fxConfig) next.fxConfig = { ...source.fxConfig };
        else delete next.fxConfig;
        if (source.calibration) {
          next.calibration = {
            ...(b.calibration ?? {}),
            ...source.calibration,
            dmxUniverse: b.calibration?.dmxUniverse,
            dmxChannel: b.calibration?.dmxChannel,
          };
        }
        return next;
      });
      setBlocks(nextBlocks);
      sendToDisplayIfController({ type: 'BLOCKS_SYNC', blocks: nextBlocks });
      flashStatus(`Applied RFX settings to all ${updatedCount} matching units`);
    },
    [sendToDisplayIfController, flashStatus]
  );

  const handleMoveBlock = useCallback(
    (id: string, gx: number, gy: number, gz: number) => {
      commitBlocks((prev) => {
        let changed = false;
        const next = prev.map((b) => {
          if (b.id !== id) return b;
          const nx = Math.round(gx * 100) / 100;
          const ny = Math.max(0, Math.round(gy * 100) / 100);
          const nz = Math.round(gz * 100) / 100;
          if (
            Math.abs(b.gx - nx) < 0.005 &&
            Math.abs(b.gy - ny) < 0.005 &&
            Math.abs(b.gz - nz) < 0.005
          ) {
            return b;
          }
          changed = true;
          return { ...b, gx: nx, gy: ny, gz: nz };
        });
        return changed ? next : null;
      });
    },
    [commitBlocks]
  );

  const handleRotateBlock = useCallback(
    (id: string, rotX: number, rotY: number, rotZ: number) => {
      const rx = Math.round(rotX * 10000) / 10000;
      const ry = Math.round(rotY * 10000) / 10000;
      const rz = Math.round(rotZ * 10000) / 10000;
      commitBlocks((prev) => {
        let changed = false;
        const next = prev.map((b) => {
          if (b.id !== id) return b;
          const prevRx = b.rotX ?? 0;
          const prevRz = b.rotZ ?? 0;
          if (
            Math.abs(prevRx - rx) < 0.0005 &&
            Math.abs(b.rotY - ry) < 0.0005 &&
            Math.abs(prevRz - rz) < 0.0005
          ) {
            return b;
          }
          changed = true;
          const updated: VoxelBlock = { ...b, rotY: ry };
          if (Math.abs(rx) > 0.0005) updated.rotX = rx;
          else delete updated.rotX;
          if (Math.abs(rz) > 0.0005) updated.rotZ = rz;
          else delete updated.rotZ;
          return updated;
        });
        return changed ? next : null;
      });
    },
    [commitBlocks]
  );

  const layerCounts = useMemo<Record<BuilderLayerId, number>>(() => {
    const counts: Record<BuilderLayerId, number> = {
      stage_led: 0,
      rigging: 0,
      lasers: 0,
      lighting_fx: 0,
      audio: 0,
      crowd: 0,
      custom_3d: 0,
    };
    for (const b of blocks) {
      counts[classifyBlockLayer(b.type)] += 1;
    }
    return counts;
  }, [blocks]);

  const handleToggleLayerVisible = useCallback((id: BuilderLayerId) => {
    setLayerVisibility((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleToggleLayerLock = useCallback((id: BuilderLayerId) => {
    setLayerLocks((prev) => ({ ...prev, [id]: !prev[id] }));
  }, []);

  const handleShowAllLayers = useCallback(() => {
    setLayerVisibility(createDefaultLayerVisibility());
    setLayerLocks(createDefaultLayerLocks());
  }, []);

  const handleImportGlb = useCallback(
    async (file: File) => {
      try {
        const asset = await importCustomGlbFile(file);
        setCustomGlbAssets(listCustomGlbAssets());
        setActiveGlbId(asset.id);
        setSelectedBlockType('custom_glb_prop');
        setEraserMode(false);
        setSelectMode(false);
        flashStatus(`3D Model ready: ${asset.name} — tap stage to place`);
      } catch (err) {
        flashStatus(err instanceof Error ? err.message : 'Failed to load .GLB/.GLTF model');
      }
    },
    [flashStatus]
  );

  const handleSelectGlbForPlace = useCallback(
    (id: string) => {
      setActiveGlbId(id);
      setSelectedBlockType('custom_glb_prop');
      setEraserMode(false);
      setSelectMode(false);
      flashStatus('Tap stage to place selected 3D model');
    },
    [flashStatus]
  );

  const handleImportLogo = useCallback(
    async (file: File) => {
      try {
        const logo = await importCustomLogoFile(file);
        setCustomLogoName(logo.name);
        setCustomLogoVersion((v) => v + 1);
        flashStatus(`Artist Logo mounted: ${logo.name}`);
      } catch (err) {
        flashStatus(err instanceof Error ? err.message : 'Failed to load logo image');
      }
    },
    [flashStatus]
  );

  const handleClearLogo = useCallback(() => {
    clearCustomLogoAsset();
    setCustomLogoName(null);
    setCustomLogoVersion((v) => v + 1);
    flashStatus('Artist Logo removed');
  }, [flashStatus]);

  const handleDeleteBlock = useCallback(
    (id: string) => {
      commitBlocks((prev) => {
        const filtered = prev.filter((b) => b.id !== id);
        return filtered.length === prev.length ? null : filtered;
      });
    },
    [commitBlocks]
  );

  const handleSelectBlockType = useCallback((type: BlockType) => {
    setSelectedBlockType(type);
    setEraserMode(false);
    setSelectMode(false);
  }, []);

  const crowdCount = useMemo(
    () => blocks.filter((b) => isCrowdBlockType(b.type)).length,
    [blocks]
  );
  useEffect(() => {
    crowdAudio.setHasCrowd(crowdCount > 0);
  }, [crowdAudio, crowdCount]);

  const placedControlHubs = useMemo<ControlSystemId[]>(() => {
    const seen = new Set<ControlSystemId>();
    for (const b of blocks) {
      if (isControlSystemType(b.type)) seen.add(b.type);
    }
    return Array.from(seen);
  }, [blocks]);

  const handleRotate45 = useCallback(() => {
    setBuildRotY((prev) => (prev + Math.PI / 4) % (Math.PI * 2));
  }, []);

  const handleCyclePitchFlip = useCallback(() => {
    setBuildPitchFlip((prev) => {
      const next: PitchFlipMode =
        prev === 'upright'
          ? 'flip_180'
          : prev === 'flip_180'
          ? 'tilt_down'
          : prev === 'tilt_down'
          ? 'tilt_up'
          : 'upright';
      const angles = getPitchFlipAngles(next);
      setBuildRotX(angles.rotX);
      setBuildRotZ(angles.rotZ);
      return next;
    });
  }, []);

  const handleSetBuildRotation = useCallback((rx: number, ry: number, rz: number) => {
    setBuildRotX(rx);
    setBuildRotY(ry);
    setBuildRotZ(rz);
    if (Math.abs(rx) < 0.01 && Math.abs(rz) < 0.01) {
      setBuildPitchFlip('upright');
    }
  }, []);

  const selectedRotation = useMemo(() => {
    if (selectedBlockIds.length !== 1) return null;
    const found = blocks.find((b) => b.id === selectedBlockIds[0]);
    if (!found) return null;
    return {
      rotX: found.rotX ?? 0,
      rotY: found.rotY ?? 0,
      rotZ: found.rotZ ?? 0,
    };
  }, [blocks, selectedBlockIds]);

  const handleSelectStageTemplate = useCallback(
    (_templateId: StageTemplateId) => {
      // Ready-made presets are disabled — always clear to Empty Arena
      const { blocks: templateBlocks, nextSeq } = instantiateStageTemplate(
        'empty_arena',
        blockSeqRef.current
      );
      blockSeqRef.current = nextSeq;
      commitBlocks(() => templateBlocks);
      setEraserMode(false);
      setSelectMode(false);
      setSelectedBlockIds([]);
      setSelectedFxBlockId(null);
      setStageSetsModalOpen(false);
      setProjectModalOpen(false);

      const nextConsole: ConsoleState = {
        ...liveConsoleRef.current,
        masterPower: false,
        momentaryBlackoutHold: false,
        calibrationPreview: false,
        activeCueId: null,
      };
      liveConsoleRef.current = nextConsole;
      setConsoleState(nextConsole);
      setActiveCamPreset('front');
      setCameraPresetRequest((prev) => ({ id: 'front', seq: (prev?.seq ?? 0) + 1 }));

      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: templateBlocks,
          consoleState: nextConsole,
          ledConfig: ledConfigRef.current,
        });
      }

      flashStatus('Cleared stage — Empty Arena ready');
    },
    [commitBlocks, flashStatus]
  );

  const handleSelectCustomStageSet = useCallback(
    (set: CustomStageSet) => {
      const { blocks: customBlocks, name, nextSeq } = instantiateCustomStageSet(
        set,
        blockSeqRef.current
      );
      blockSeqRef.current = nextSeq;
      commitBlocks(() => customBlocks);
      setEraserMode(false);
      setSelectMode(false);
      setSelectedBlockIds([]);
      setSelectedFxBlockId(null);
      setStageSetsModalOpen(false);
      setProjectModalOpen(false);

      const nextConsole: ConsoleState = {
        ...liveConsoleRef.current,
        masterPower: false,
        momentaryBlackoutHold: false,
        calibrationPreview: false,
        activeCueId: null,
      };
      liveConsoleRef.current = nextConsole;
      setConsoleState(nextConsole);
      setActiveCamPreset('front');
      setCameraPresetRequest((prev) => ({ id: 'front', seq: (prev?.seq ?? 0) + 1 }));

      if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: customBlocks,
          consoleState: nextConsole,
          ledConfig: ledConfigRef.current,
        });
      }

      flashStatus(`Loaded "${name}" (${customBlocks.length} items · Lights OFF)`);
    },
    [commitBlocks, flashStatus]
  );

  const handleImportCustomStageSet = useCallback(
    async (file: File, loadImmediately: boolean): Promise<CustomStageSet> => {
      const text = await file.text();
      const parsedSet = parseAndValidateStageSetJson(text, file.name);
      const updated = upsertCustomStageSet(parsedSet);
      setCustomStageSets(updated);

      if (loadImmediately) {
        handleSelectCustomStageSet(parsedSet);
      } else {
        flashStatus(`Imported "${parsedSet.title}" (${parsedSet.itemCount} items) to Stage Sets`);
      }

      return parsedSet;
    },
    [flashStatus, handleSelectCustomStageSet]
  );

  const handleDeleteCustomStageSet = useCallback(
    (setId: string) => {
      const updated = deleteCustomStageSet(setId);
      setCustomStageSets(updated);
      flashStatus('Removed custom stage set');
    },
    [flashStatus]
  );

  const handleExportStageTemplate = useCallback(
    (_templateId: StageTemplateId) => {
      const payload = buildStageTemplateExportPayload('empty_arena');
      exportStageSetJsonFile(payload);
      flashStatus(`Exported ${payload.title} JSON template`);
    },
    [flashStatus]
  );

  const handleExportCustomStageSet = useCallback(
    (set: CustomStageSet) => {
      const payload = buildCustomStageSetExportPayload(set);
      exportStageSetJsonFile(payload);
      flashStatus(`Exported ${payload.title} JSON`);
    },
    [flashStatus]
  );

  const handleExportSavedProjectAsStageSet = useCallback(
    (project: SavedStageProject) => {
      const cleanSpecs = project.blocks.map(({ id: _id, ...spec }) => spec);
      exportStageSetJsonFile({
        schema: 'beyond3d-stage-set-v1',
        id: project.id,
        title: project.name,
        name: project.name,
        subtitle: 'Custom saved stage build',
        vibe: 'Custom Build',
        accent: 'cyan',
        specs: 'Custom Layout · Cues & Channels Ready',
        highlights: 'Custom Layout · Cues & Channels Ready',
        itemCount: cleanSpecs.length,
        blocks: cleanSpecs,
      });
      flashStatus(`Exported ${project.name} stage set JSON`);
    },
    [flashStatus]
  );

  const handleFillArenaCrowd = useCallback(() => {
    const existing = blocksRef.current;
    const getFootprint = (b: VoxelBlock) => {
      const dims = getBlockDimensions(
        b.type,
        { shape: b.shape, scaleW: b.scaleW, scaleH: b.scaleH },
        { width: b.ledW, height: b.ledH },
        { spanLength: b.trussLen, whiteCanopy: b.whiteCanopy }
      );
      const c = Math.abs(Math.cos(b.rotY));
      const s = Math.abs(Math.sin(b.rotY));
      return {
        w: dims.w * c + dims.d * s,
        d: dims.w * s + dims.d * c,
      };
    };

    // Detect front edge of barricades or ground-level stage deck to place fans right behind it
    let barrierFrontZ = -Infinity;
    let stageFrontZ = -Infinity;
    for (const b of existing) {
      if (isCrowdBlockType(b.type) || b.type === 'foh_booth') continue;
      if (b.gy >= 2.2) continue;
      const fp = getFootprint(b);
      const frontEdge = b.gz + fp.d * 0.5;
      if (b.type === 'mojo_barrier' && b.gz > -2 && b.gz < 9) {
        if (frontEdge > barrierFrontZ) barrierFrontZ = frontEdge;
      } else if (b.type === 'stage_block' && b.gz > -8 && b.gz < 7) {
        if (frontEdge > stageFrontZ) stageFrontZ = frontEdge;
      }
    }

    const baseEdgeZ =
      barrierFrontZ > -Infinity
        ? barrierFrontZ
        : stageFrontZ > -Infinity
          ? stageFrontZ + 0.9
          : 1.6;
    const rowStartZ = Math.max(2.4, Math.min(8.5, Number((baseEdgeZ + 1.15).toFixed(2))));

    const footprints = existing
      .filter((b) => b.gy < 2.4)
      .map((b) => {
        const fp = getFootprint(b);
        return { x: b.gx, z: b.gz, w: fp.w, d: fp.d };
      });

    const collides = (cx: number, cz: number, cw: number, cd: number) =>
      footprints.some(
        (f) =>
          Math.abs(cx - f.x) < (cw + f.w) * 0.5 + 0.18 &&
          Math.abs(cz - f.z) < (cd + f.d) * 0.5 + 0.18
      );

    const added: VoxelBlock[] = [];
    const nowTag = Date.now().toString(36);

    // 0. Ensure front-of-stage Mojo barricade & security pit exist if none placed
    if (barrierFrontZ === -Infinity) {
      const barrierZ = Number(Math.max(0.9, rowStartZ - 1.55).toFixed(2));
      for (let x = -11; x <= 11; x++) {
        if (!collides(x, barrierZ, 1.0, 1.08)) {
          added.push({
            id: `vb-${++blockSeqRef.current}-${nowTag}`,
            type: 'mojo_barrier',
            gx: x,
            gy: 0,
            gz: barrierZ,
            rotY: 0,
          });
          footprints.push({ x, z: barrierZ, w: 1.0, d: 1.08 });
        }
      }
    }

    // 1. Front-row concert line right behind the barricade / stage front
    const frontXs = [-11.4, -7.6, -3.8, 0, 3.8, 7.6, 11.4];
    for (const x of frontXs) {
      if (!collides(x, rowStartZ, 3.6, 1.4)) {
        added.push({
          id: `vb-${++blockSeqRef.current}-${nowTag}`,
          type: 'crowd_row',
          gx: x,
          gy: 0,
          gz: rowStartZ,
          rotY: 0,
        });
        footprints.push({ x, z: rowStartZ, w: 3.6, d: 1.4 });
      }
    }

    // 2. Main festival arena floor crowd patches
    const patchXs = [-9.6, -4.8, 0, 4.8, 9.6];
    for (let z = Number((rowStartZ + 3.25).toFixed(2)); z <= 15.6; z = Number((z + 4.8).toFixed(2))) {
      for (const x of patchXs) {
        if (!collides(x, z, 4.6, 4.6)) {
          added.push({
            id: `vb-${++blockSeqRef.current}-${nowTag}`,
            type: 'crowd_large',
            gx: x,
            gy: 0,
            gz: z,
            rotY: 0,
          });
          footprints.push({ x, z, w: 4.6, d: 4.6 });
        }
      }
    }

    if (added.length === 0) {
      flashStatus('Arena crowd area already filled');
      return;
    }

    commitBlocks((prev) => [...prev, ...added]);
    flashStatus(`Added ${added.length} crowd sections`);
  }, [commitBlocks, flashStatus]);

  const handleClearCrowd = useCallback(() => {
    const hasCrowd = blocksRef.current.some((b) => isCrowdBlockType(b.type));
    if (!hasCrowd) return;
    commitBlocks((prev) => {
      const next = prev.filter((b) => !isCrowdBlockType(b.type));
      return next.length === prev.length ? null : next;
    });
    flashStatus('Cleared crowd');
  }, [commitBlocks, flashStatus]);

  const handleToggleEraser = useCallback(() => {
    setEraserMode((v) => {
      const next = !v;
      if (next) setSelectMode(false);
      return next;
    });
  }, []);

  const handleToggleSelectMode = useCallback(() => {
    setSelectMode((v) => {
      const next = !v;
      if (next) setEraserMode(false);
      return next;
    });
  }, []);

  const handleClearAll = useCallback(() => {
    commitBlocks((prev) => (prev.length === 0 ? null : []));
    setEraserMode(false);
    setSelectMode(false);
    setSelectedBlockIds([]);
    flashStatus('Cleared venue');
  }, [commitBlocks, flashStatus]);

  const activeProjectName = useMemo(() => {
    if (!activeProjectId) return '';
    return savedProjects.find((p) => p.id === activeProjectId)?.name ?? '';
  }, [activeProjectId, savedProjects]);

  const buildCurrentProjectSnapshot = useCallback(
    (name: string, idOverride?: string): SavedStageProject => ({
      version: 1,
      id: idOverride ?? createProjectId(),
      name: name.trim() || 'Stage Build',
      updatedAt: Date.now(),
      blocks: blocksRef.current,
      stageConfig: stageConfigRef.current,
      ledConfig: ledConfigRef.current,
      trussConfig: trussConfigRef.current,
      modelCalibrations: liveConsoleRef.current.modelCalibrations ?? {},
      laserGroups: liveConsoleRef.current.laserGroups ?? {},
      logoLasText: liveConsoleRef.current.logoLasText || 'BEYOND3D',
      savedCues: liveConsoleRef.current.savedCues ?? [],
      activeControlMode: liveConsoleRef.current.activeControlMode ?? null,
      floorPreset: liveConsoleRef.current.floorPreset ?? 'arena_marley',
      skyMood: liveConsoleRef.current.skyMood ?? 'night',
      venueSurrounding: liveConsoleRef.current.venueSurrounding ?? 'none',
    }),
    []
  );

  const applyProjectToWorkspace = useCallback(
    (proj: SavedStageProject, opts?: { skipPeerBroadcast?: boolean }) => {
      commitBlocks(() => proj.blocks);
      setStageConfig(proj.stageConfig);
      setLedConfig(proj.ledConfig);
      setTrussConfig(proj.trussConfig);
      setEraserMode(false);
      setSelectMode(false);
      setSelectedBlockIds([]);
      setSelectedFxBlockId(null);

      try {
        localStorage.setItem(CUES_STORAGE_KEY, JSON.stringify(proj.savedCues));
        if (proj.floorPreset) localStorage.setItem('beyond3d_floor_preset', proj.floorPreset);
        if (proj.skyMood) localStorage.setItem('beyond3d_sky_mood', proj.skyMood);
        if (proj.venueSurrounding) {
          localStorage.setItem('beyond3d_venue_surrounding', proj.venueSurrounding);
        }
      } catch {
        // ignore quota
      }

      const nextConsole: ConsoleState = {
        ...liveConsoleRef.current,
        modelCalibrations: proj.modelCalibrations ?? {},
        laserGroups: proj.laserGroups ?? {},
        logoLasText: proj.logoLasText || 'BEYOND3D',
        savedCues: proj.savedCues,
        activeCueId: null,
        activeControlMode: proj.activeControlMode ?? null,
        floorPreset: proj.floorPreset ?? liveConsoleRef.current.floorPreset ?? 'arena_marley',
        skyMood: proj.skyMood ?? liveConsoleRef.current.skyMood ?? 'night',
        venueSurrounding:
          proj.venueSurrounding ?? liveConsoleRef.current.venueSurrounding ?? 'none',
      };
      liveConsoleRef.current = nextConsole;
      setConsoleState(nextConsole);
      setActiveProjectId(proj.id);
      setStoredActiveProjectId(proj.id);

      if (!opts?.skipPeerBroadcast && dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'STAGE_PROJECT_SYNC',
          project: proj,
          sourceRole: dualRoleRef.current,
          autoApply: true,
        });
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: proj.blocks,
          consoleState: nextConsole,
          ledConfig: proj.ledConfig,
        });
      }
    },
    [commitBlocks]
  );

  const shareCopyTimerRef = useRef<number | null>(null);
  const handleShareStageLink = useCallback(() => {
    try {
      const hash = encodeStageShareHash({
        name: activeProjectName || 'BEYOND3D Stage',
        djName: liveConsoleRef.current.logoLasText || 'BEYOND3D',
        floorPreset: liveConsoleRef.current.floorPreset ?? 'arena_marley',
        skyMood: liveConsoleRef.current.skyMood ?? 'night',
        venueSurrounding: liveConsoleRef.current.venueSurrounding ?? 'none',
        theme: appTheme,
        blocks: blocksRef.current,
      });
      const url = `${window.location.origin}${window.location.pathname}${hash}`;
      window.history.replaceState(null, '', hash);
      if (navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(url).catch(() => {
          // ignore clipboard permission rejections in sandboxed iframes
        });
      }
      setShareCopied(true);
      flashStatus(`Share link copied (${blocksRef.current.length} blocks)`);
      if (shareCopyTimerRef.current !== null) window.clearTimeout(shareCopyTimerRef.current);
      shareCopyTimerRef.current = window.setTimeout(() => setShareCopied(false), 2600);
    } catch {
      flashStatus('Unable to generate share link');
    }
  }, [activeProjectName, appTheme, flashStatus]);

  // Auto-load a shared #stage=... link on startup if present in the URL hash
  const sharedHashLoadedRef = useRef(false);
  useEffect(() => {
    if (sharedHashLoadedRef.current || typeof window === 'undefined') return;
    sharedHashLoadedRef.current = true;
    if (!window.location.hash.startsWith('#stage=')) return;
    const decoded = decodeStageShareHash(window.location.hash);
    if (!decoded || decoded.blocks.length === 0) return;

    commitBlocks(() => decoded.blocks);
    const validSurroundings = new Set([
      'none',
      'stadium',
      'mountains',
      'city_skyline',
      'island_sea',
      'mega_tent',
    ]);
    const patch: Partial<ConsoleState> = {};
    if (decoded.djName) patch.logoLasText = decoded.djName;
    if (decoded.floorPreset) patch.floorPreset = decoded.floorPreset;
    if (decoded.skyMood) patch.skyMood = decoded.skyMood;
    if (decoded.venueSurrounding && validSurroundings.has(decoded.venueSurrounding)) {
      patch.venueSurrounding = decoded.venueSurrounding as ConsoleState['venueSurrounding'];
    }
    if (decoded.theme) {
      handleChangeAppTheme(normalizeAppTheme(decoded.theme));
    }
    if (Object.keys(patch).length > 0) {
      const next = { ...liveConsoleRef.current, ...patch };
      liveConsoleRef.current = next;
      setConsoleState(next);
    }
    setHomeDashboardOpen(false);
    setShowIntro(false);
    flashStatus(`Loaded shared stage: ${decoded.name} (${decoded.blocks.length} blocks)`);
  }, [commitBlocks, flashStatus]);

  const handleOpenSaveProject = useCallback(() => {
    setSavedProjects(loadSavedProjects());
    setProjectModalTab('save');
    setProjectModalOpen(true);
  }, []);

  const handleOpenLoadProject = useCallback(() => {
    setSavedProjects(loadSavedProjects());
    setProjectModalTab('load');
    setProjectModalOpen(true);
  }, []);

  const warnStorageFailure = useCallback(
    (quotaExceeded: boolean) => {
      if (language === 'ar') {
        flashStatus(
          quotaExceeded
            ? 'مساحة حفظ المتصفح ممتلئة! احذف مشروعاً قديماً أو صدّر هذا المشروع كملف .beyond3d.json'
            : 'تعذّر الحفظ في ذاكرة المتصفح — يمكنك التصدير كملف .beyond3d.json',
          5600
        );
      } else if (language === 'fr') {
        flashStatus(
          quotaExceeded
            ? 'Stockage navigateur saturé ! Supprimez un ancien projet ou exportez en .beyond3d.json'
            : 'Sauvegarde navigateur impossible — utilisez l’export .beyond3d.json',
          5600
        );
      } else if (language === 'de') {
        flashStatus(
          quotaExceeded
            ? 'Browser-Speicher voll! Altes Projekt löschen oder als .beyond3d.json exportieren'
            : 'Speichern im Browser fehlgeschlagen — bitte als .beyond3d.json exportieren',
          5600
        );
      } else {
        flashStatus(
          quotaExceeded
            ? 'Browser storage full! Delete an old project or export as .beyond3d.json'
            : 'Unable to persist to browser storage — export as .beyond3d.json',
          5600
        );
      }
    },
    [flashStatus, language]
  );

  const handleSaveProject = useCallback(
    async (name: string, overwriteActive: boolean) => {
      const targetId =
        overwriteActive && activeProjectId ? activeProjectId : createProjectId();
      const snapshot = buildCurrentProjectSnapshot(name, targetId);
      setActiveProjectId(snapshot.id);
      setProjectModalOpen(false);

      const saveRes = await upsertSavedProjectAsync(snapshot);
      setSavedProjects(saveRes.projects);

      if (!saveRes.ok) {
        warnStorageFailure(saveRes.quotaExceeded);
        return;
      }

      if (dualStatusRef.current === 'connected') {
        peerManagerRef.current?.send({
          type: 'STAGE_PROJECT_SYNC',
          project: snapshot,
          sourceRole: dualRoleRef.current,
          autoApply: true,
        });
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: snapshot.blocks,
          consoleState: liveConsoleRef.current,
          ledConfig: snapshot.ledConfig,
        });
        flashStatus(
          `Saved "${snapshot.name}" & synced to ${
            dualRoleRef.current === 'display' ? 'Remote' : 'Display'
          } (${snapshot.blocks.length} items)`,
          3400
        );
      } else {
        flashStatus(`Saved "${snapshot.name}" (${snapshot.blocks.length} items)`);
      }
    },
    [activeProjectId, buildCurrentProjectSnapshot, flashStatus, warnStorageFailure]
  );

  const handleLoadProject = useCallback(
    (project: SavedStageProject) => {
      applyProjectToWorkspace(project);
      setProjectModalOpen(false);
      setStageSetsModalOpen(false);
      flashStatus(`Loaded "${project.name}" (${project.blocks.length} items)`);
    },
    [applyProjectToWorkspace, flashStatus]
  );

  const handleSyncStageToRemote = useCallback(
    async (nameDraft: string, projectOverride?: SavedStageProject) => {
      if (dualStatusRef.current !== 'connected') {
        setProjectModalOpen(false);
        setDualModalOpen(true);
        flashStatus('Pair your Remote Controller via 4-digit Room Code to sync', 3200);
        return;
      }

      if (projectOverride) {
        const isCurrentActive = projectOverride.id === activeProjectIdRef.current;
        peerManagerRef.current?.send({
          type: 'STAGE_PROJECT_SYNC',
          project: projectOverride,
          sourceRole: dualRoleRef.current,
          autoApply: isCurrentActive,
        });
        if (isCurrentActive) {
          peerManagerRef.current?.send({
            type: 'SYNC_STATE',
            blocks: projectOverride.blocks,
            consoleState: liveConsoleRef.current,
            ledConfig: projectOverride.ledConfig,
          });
        }
        flashStatus(`Syncing "${projectOverride.name}" to Remote...`, 3000);
        return;
      }

      const activeSaved = activeProjectIdRef.current
        ? savedProjectsRef.current.find((p) => p.id === activeProjectIdRef.current)
        : undefined;

      const snapshot: SavedStageProject =
        blocksRef.current.length > 0
          ? buildCurrentProjectSnapshot(
              nameDraft.trim() || activeSaved?.name || 'Custom Stage',
              activeSaved?.id ?? activeProjectIdRef.current ?? createProjectId()
            )
          : activeSaved ?? savedProjectsRef.current[0] ?? buildCurrentProjectSnapshot(nameDraft || 'Custom Stage');

      const saveRes = await upsertSavedProjectAsync(snapshot);
      setSavedProjects(saveRes.projects);
      setActiveProjectId(snapshot.id);

      peerManagerRef.current?.send({
        type: 'STAGE_PROJECT_SYNC',
        project: snapshot,
        sourceRole: dualRoleRef.current,
        autoApply: true,
      });
      peerManagerRef.current?.send({
        type: 'SYNC_STATE',
        blocks: snapshot.blocks,
        consoleState: liveConsoleRef.current,
        ledConfig: snapshot.ledConfig,
      });

      setProjectModalOpen(false);
      if (!saveRes.ok) {
        warnStorageFailure(saveRes.quotaExceeded);
      } else {
        flashStatus(`Syncing "${snapshot.name}" to Remote...`, 3000);
      }
    },
    [buildCurrentProjectSnapshot, flashStatus, warnStorageFailure]
  );

  const handleDeleteProject = useCallback(
    async (projectId: string) => {
      const updated = await deleteSavedProjectAsync(projectId);
      setSavedProjects(updated);
      if (activeProjectId === projectId) {
        setActiveProjectId(null);
      }
      flashStatus('Deleted saved project');
    },
    [activeProjectId, flashStatus]
  );

  const handleExportCurrentJson = useCallback(
    (name: string) => {
      const snapshot = buildCurrentProjectSnapshot(
        name || activeProjectName || 'BEYOND3D Stage',
        activeProjectId ?? createProjectId()
      );
      exportProjectJsonFile(snapshot);
      flashStatus(`Exported ${snapshot.name}.beyond3d.json`);
    },
    [activeProjectId, activeProjectName, buildCurrentProjectSnapshot, flashStatus]
  );

  const handleExportProjectJson = useCallback(
    (project: SavedStageProject) => {
      exportProjectJsonFile(project);
      flashStatus(`Exported ${project.name}.beyond3d.json`);
    },
    [flashStatus]
  );

  const handleImportProjectJson = useCallback(
    async (file: File) => {
      const text = await file.text();
      const imported = parseImportedProjectJson(text, file.name);
      const saveRes = await upsertSavedProjectAsync(imported);
      setSavedProjects(saveRes.projects);
      applyProjectToWorkspace(imported);
      setProjectModalOpen(false);
      if (!saveRes.ok) {
        warnStorageFailure(saveRes.quotaExceeded);
      } else {
        flashStatus(`Imported "${imported.name}" (${imported.blocks.length} items)`);
      }
    },
    [applyProjectToWorkspace, flashStatus, warnStorageFailure]
  );

  const handleStartDisplayHost = useCallback(() => {
    setDualModalOpen(false);
    setStageAudioUnmuted(false);
    setMode('console');
    window.scrollTo(0, 0);
    enterLiveScreenMode();
    peerManagerRef.current?.startDisplayHost();
  }, []);

  const handleConnectController = useCallback((code: string) => {
    peerManagerRef.current?.connectToDisplay(code);
  }, []);

  const handleDisconnectDual = useCallback(() => {
    peerManagerRef.current?.disconnect();
    remoteAudioRef.current = null;
    remoteAudioStreamRef.current = null;
    audioEngine.detachRemoteStream();
    if (remoteAudioElRef.current) {
      remoteAudioElRef.current.srcObject = null;
    }
    setStageAudioUnmuted(false);
    setDualModalOpen(false);
    exitLiveScreenMode();
  }, [audioEngine]);

  const handleResyncStage = useCallback(() => {
    if (dualRoleRef.current === 'controller' && dualStatusRef.current === 'connected') {
      if (blocksRef.current.length > 0) {
        peerManagerRef.current?.send({
          type: 'SYNC_STATE',
          blocks: blocksRef.current,
          consoleState: consoleStateRef.current,
          ledConfig: ledConfigRef.current,
        });
        flashStatus('Stage synced to Display');
      } else {
        peerManagerRef.current?.send({ type: 'REQUEST_STATE' });
        flashStatus('Requested stage from Display');
      }
    }
  }, [flashStatus]);

  const handleDownloadSingleHtml = useCallback(() => {
    const link = document.createElement('a');
    link.href = '/concert-stage-visualizer.html';
    link.download = 'concert-stage-visualizer.html';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, []);

  const handleDownloadSourceZip = useCallback(async () => {
    if (isPackagingZip) return;
    setIsPackagingZip(true);
    try {
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      const { exportProjectSourceZip } = await import('./utils/exportSourceZip');
      const { fileCount } = await exportProjectSourceZip();
      flashStatus(`Downloaded beyond3d-stage-app.zip (${fileCount} files)`);
    } catch (err) {
      flashStatus(err instanceof Error ? err.message : 'ZIP export failed');
    } finally {
      window.setTimeout(() => setIsPackagingZip(false), 600);
    }
  }, [isPackagingZip, flashStatus]);

  const activeAnchorBlock = useMemo(
    () => (activeAnchorBlockId ? blocks.find((b) => b.id === activeAnchorBlockId) ?? null : null),
    [blocks, activeAnchorBlockId]
  );

  const rfxTargetBlock = useMemo(() => {
    const id = selectedFxBlockId ?? activeAnchorBlockId;
    if (id) {
      const found = blocks.find((b) => b.id === id);
      if (found) return found;
    }
    if (selectedBlockIds.length > 0) {
      const selMatch = selectedBlockIds
        .map((sid) => blocks.find((b) => b.id === sid))
        .find((b) => b && isRfxConfigurableType(b.type));
      if (selMatch) return selMatch;
    }
    return null;
  }, [blocks, selectedFxBlockId, activeAnchorBlockId, selectedBlockIds]);

  const remoteActiveTargetBlock = useMemo(() => {
    const { blockId } = resolveRemoteControllerTargetBlockId({
      activeAnchorBlockId,
      selectedBlockIds,
      hoverHitBlockId: remoteHoverHitBlockId,
      blocks,
    });
    return blockId ? blocks.find((b) => b.id === blockId) ?? null : null;
  }, [activeAnchorBlockId, selectedBlockIds, remoteHoverHitBlockId, blocks]);

  const isDisplayMode = dualRole === 'display';
  const isControllerLinked = dualRole === 'controller' && dualStatus === 'connected';
  const showFullConsole =
    !clientPreviewMode &&
    shouldShowStandaloneLiveMode({
      mode,
      dualRole,
      isControllerLinked,
    });
  const useRemoteBuilderPad =
    !isDisplayMode && isControllerLinked && mode === 'builder' && !remoteLocal3dPreview;
  const useRemoteTrackpadDeck = useRemoteBuilderPad && remotePadView === 'trackpad';
  const displayAllowBuilderScene = isDisplayMode && remoteControllerMode === 'builder';

  useEffect(() => {
    if (!isControllerLinked) {
      setRemoteLocal3dPreview(false);
    }
  }, [isControllerLinked]);

  // --- Timecode Cue Execution, Show Recorder & Web MIDI ---
  const triggerMomentaryBurst = useCallback(
    (field: 'flamesBurst' | 'cryoBurst' | 'sparksBurst', durationMs = 1500) => {
      handleChangeConsole({ masterPower: true, [field]: true });
      const tid = window.setTimeout(() => {
        handleChangeConsole({ [field]: false });
      }, durationMs);
      timecodeBurstTimersRef.current.push(tid);
    },
    [handleChangeConsole]
  );

  const handlePreviewTimelinePatch = useCallback(
    (
      patch: Partial<ConsoleState>,
      nextLedUseMedia?: boolean,
      triggers?: { triggerFireworks?: boolean; triggerStreamers?: boolean; triggerHeavyDrop?: boolean }
    ) => {
      if (nextLedUseMedia !== undefined) {
        handleChangeLedConfig({ useMedia: nextLedUseMedia });
      }
      const curr = liveConsoleRef.current;
      const merged: Partial<ConsoleState> = { ...patch };
      const hasActiveBlockPyro = Object.values(merged.blockFxOverrides ?? {}).some(
        (cfg) => cfg && cfg.enabled !== false && (cfg.pyroMode === 'active' || cfg.pyroMode === 'pulse')
      );
      const hasFxOrTrigger =
        Boolean(merged.flamesBurst) ||
        Boolean(merged.flameCannonHold) ||
        Boolean(merged.cryoBurst) ||
        Boolean(merged.sparksBurst) ||
        Boolean(merged.waterfallPyroActive) ||
        Boolean(merged.megaSmokeActive) ||
        hasActiveBlockPyro ||
        Boolean(triggers?.triggerFireworks) ||
        Boolean(triggers?.triggerStreamers) ||
        Boolean(triggers?.triggerHeavyDrop);

      if (hasFxOrTrigger) {
        merged.masterPower = true;
        if ((curr.masterDimmer ?? 1) < 0.25) {
          merged.masterDimmer = 0.95;
        }
      }
      if (triggers?.triggerFireworks) {
        merged.fireworksSeq = (curr.fireworksSeq ?? 0) + 1;
      }
      if (triggers?.triggerStreamers) {
        merged.streamersSeq = (curr.streamersSeq ?? 0) + 1;
      }
      if (triggers?.triggerHeavyDrop) {
        merged.heavyDropSeq = (curr.heavyDropSeq ?? 0) + 1;
      }
      if (merged.activeCamPreset && merged.cinemaOrbit === false) {
        handleSelectCameraPreset(merged.activeCamPreset);
      }
      if (Object.keys(merged).length > 0) {
        handleChangeConsole(merged);
      }
    },
    [handleChangeConsole, handleChangeLedConfig, handleSelectCameraPreset]
  );

  const executeTimelineCue = useCallback(
    (cue: TimelineCue, options?: { skipAutoReset?: boolean }) => {
      const curr = liveConsoleRef.current;
      const skipAutoReset = Boolean(options?.skipAutoReset);
      if (cue.targetBlockId) {
        const pieceCfg: PieceFxConfig = {
          enabled: true,
          ...(cue.pieceFx ?? {}),
        };
        if (
          pieceCfg.laserPattern === 'blackout' ||
          pieceCfg.lightMode === 'off' ||
          pieceCfg.pyroMode === 'off'
        ) {
          pieceCfg.enabled = false;
        } else if (
          cue.track === 'fx' &&
          !cue.triggerFireworks &&
          !cue.triggerStreamers &&
          (!pieceCfg.pyroMode || pieceCfg.pyroMode === 'inherit')
        ) {
          pieceCfg.pyroMode = 'active';
        }
        const unitPatch: Partial<ConsoleState> = {
          masterPower: pieceCfg.enabled !== false ? true : curr.masterPower,
          blockFxOverrides: {
            ...(curr.blockFxOverrides ?? {}),
            [cue.targetBlockId]: pieceCfg,
          },
        };
        if (pieceCfg.enabled !== false && (curr.masterDimmer ?? 1) < 0.25) {
          unitPatch.masterDimmer = 0.95;
        }
        handleChangeConsole(unitPatch);
        flashStatus(`TC Unit Cue: ${cue.label}`);
        return;
      }
      switch (cue.action) {
        case 'console_patch': {
          if (cue.ledUseMedia !== undefined) {
            handleChangeLedConfig({ useMedia: cue.ledUseMedia });
          }
          const rawPatch: Partial<ConsoleState> = { ...(cue.consolePatch ?? {}) };
          if (cue.triggerFireworks) {
            rawPatch.fireworksSeq = (curr.fireworksSeq ?? 0) + 1;
            rawPatch.masterPower = true;
          }
          if (cue.triggerStreamers) {
            rawPatch.streamersSeq = (curr.streamersSeq ?? 0) + 1;
            rawPatch.masterPower = true;
          }
          if (cue.triggerHeavyDrop) {
            rawPatch.heavyDropSeq = (curr.heavyDropSeq ?? 0) + 1;
            rawPatch.masterPower = true;
          }
          if (
            (rawPatch.flamesBurst ||
              rawPatch.flameCannonHold ||
              rawPatch.cryoBurst ||
              rawPatch.sparksBurst ||
              rawPatch.waterfallPyroActive) &&
            (curr.masterDimmer ?? 1) < 0.25
          ) {
            rawPatch.masterPower = true;
            rawPatch.masterDimmer = 0.95;
          }

          if (rawPatch.activeCamPreset && rawPatch.cinemaOrbit === false) {
            handleSelectCameraPreset(rawPatch.activeCamPreset);
          }

          if (!skipAutoReset) {
            const burstDurationMs = Math.max(450, Math.round((cue.durationSec ?? 2.2) * 1000));
            for (const field of ['flamesBurst', 'flameCannonHold', 'cryoBurst', 'sparksBurst'] as const) {
              if (rawPatch[field] === true) {
                const tid = window.setTimeout(() => {
                  handleChangeConsole({ [field]: false });
                }, burstDurationMs);
                timecodeBurstTimersRef.current.push(tid);
              }
            }
            if (rawPatch.laserOverdriveHold === true) {
              const tid = window.setTimeout(() => {
                handleChangeConsole({ laserOverdriveHold: false });
              }, burstDurationMs);
              timecodeBurstTimersRef.current.push(tid);
            }
          }

          const fadeMs = Math.max(0, Math.round((cue.fadeSec ?? 0) * 1000));
          if (fadeMs > 50 && Object.keys(rawPatch).length > 0) {
            if (cueFadeRafRef.current !== null) {
              cancelAnimationFrame(cueFadeRafRef.current);
              cueFadeRafRef.current = null;
            }
            const fromSnapshot: ConsoleState = { ...curr };
            const startedAt = performance.now();
            let discreteApplied = false;
            const step = (now: number) => {
              const progress = Math.min(1, (now - startedAt) / fadeMs);
              if (progress >= 1) {
                cueFadeRafRef.current = null;
                handleChangeConsole(rawPatch);
                return;
              }
              const partial = interpolateConsoleCrossfade(fromSnapshot, rawPatch, progress);
              if (!discreteApplied && progress >= 0.15) {
                discreteApplied = true;
                handleChangeConsole(partial);
              } else {
                handleLiveConsoleChange(partial);
              }
              cueFadeRafRef.current = requestAnimationFrame(step);
            };
            cueFadeRafRef.current = requestAnimationFrame(step);
          } else if (Object.keys(rawPatch).length > 0) {
            handleChangeConsole(rawPatch);
          }
          break;
        }
        case 'power_on':
          handleChangeConsole({ masterPower: true, masterDimmer: Math.max(0.85, curr.masterDimmer) });
          break;
        case 'blackout':
          handleChangeConsole({ masterPower: false, manualStrobeHold: false });
          break;
        case 'color_palette': {
          const val = cue.value || 'cyan';
          if (val === 'amber' || val === 'gold') {
            handleChangeConsole({
              colorPalette: 'gold',
              laserColorPalette: 'gold',
              lightColorPalette: 'amber',
              ledColorPalette: 'gold',
            });
          } else if (val === 'magenta' || val === 'purple') {
            handleChangeConsole({
              colorPalette: 'purple',
              laserColorPalette: 'uv_purple',
              lightColorPalette: 'electric_purple',
              ledColorPalette: 'electric_purple',
            });
          } else if (val === 'rainbow') {
            handleChangeConsole({
              colorPalette: 'rainbow',
              laserColorPalette: 'rainbow',
              lightColorPalette: 'color_chase',
              ledColorPalette: 'rgb_spectrum',
            });
          } else {
            handleChangeConsole({
              colorPalette: 'cyan',
              laserColorPalette: 'cyber_cyan',
              lightColorPalette: 'cyan',
              ledColorPalette: 'cyber_cyan',
            });
          }
          break;
        }
        case 'laser_pattern':
          if (cue.value) {
            handleChangeConsole({
              masterPower: true,
              laserPattern: cue.value as ConsoleState['laserPattern'],
            });
          }
          break;
        case 'strobe_on':
          handleChangeConsole({ masterPower: true, manualStrobeHold: true });
          break;
        case 'strobe_off':
          handleChangeConsole({ manualStrobeHold: false });
          break;
        case 'fireworks':
          handleChangeConsole({
            masterPower: true,
            fireworksSeq: (curr.fireworksSeq ?? 0) + 1,
          });
          break;
        case 'pyro_burst':
          triggerMomentaryBurst('flamesBurst', Math.max(600, Math.round((cue.durationSec ?? 1.6) * 1000)));
          break;
        case 'cryo_burst':
          triggerMomentaryBurst('cryoBurst', Math.max(600, Math.round((cue.durationSec ?? 1.6) * 1000)));
          break;
        case 'confetti':
          triggerMomentaryBurst('sparksBurst', Math.max(600, Math.round((cue.durationSec ?? 1.5) * 1000)));
          handleChangeConsole({
            masterPower: true,
            streamersSeq: (curr.streamersSeq ?? 0) + 1,
          });
          break;
        case 'streamers':
          handleChangeConsole({
            masterPower: true,
            streamersSeq: (curr.streamersSeq ?? 0) + 1,
          });
          break;
        case 'waterfall_on':
          handleChangeConsole({ masterPower: true, waterfallPyroActive: true });
          break;
        case 'waterfall_off':
          handleChangeConsole({ waterfallPyroActive: false });
          break;
        case 'balloons_on':
          handleChangeConsole({ arenaBalloonsActive: true });
          break;
        case 'balloons_off':
          handleChangeConsole({ arenaBalloonsActive: false });
          break;
        case 'wristbands':
          handleChangeConsole({
            masterPower: true,
            wristbandMode: (cue.value as ConsoleState['wristbandMode']) || 'wave',
          });
          break;
        case 'gobo':
          handleChangeConsole({
            masterPower: true,
            goboPattern: (cue.value as ConsoleState['goboPattern']) || 'star',
          });
          break;
        case 'dimmer': {
          const v = Math.max(0, Math.min(1, Number(cue.value) || 1));
          handleChangeConsole({ masterDimmer: v });
          break;
        }
        case 'camera': {
          const camMap: Record<string, CameraPresetId> = {
            front: 'front',
            top: 'top',
            angle: 'crowd',
            crowd: 'crowd',
            crowd_pov: 'rail',
            rail: 'rail',
            dj_pov: 'dj',
            dj: 'dj',
            stage_left: 'stage_left',
            stage_right: 'stage_right',
            foh_wide: 'foh_wide',
            low_hero: 'low_hero',
            aerial_corner: 'aerial_corner',
          };
          const preset = camMap[cue.value || 'front'] ?? 'front';
          handleSelectCameraPreset(preset);
          break;
        }
      }
      flashStatus(`TC Cue: ${cue.label}`);
    },
    [
      handleChangeConsole,
      handleLiveConsoleChange,
      handleChangeLedConfig,
      handleSelectCameraPreset,
      triggerMomentaryBurst,
      flashStatus,
    ]
  );

  // rAF Playback loop for Timecode Show Timeline
  useEffect(() => {
    if (!timecodePlaying) return undefined;
    let rafId = 0;
    let lastFrameMs = performance.now();
    let localHead = timecodePlayheadRef.current;
    if (localHead <= 0.01) {
      timecodeLastStepRef.current = -1;
    } else {
      timecodeLastStepRef.current = localHead;
    }

    const tick = (now: number) => {
      const dt = Math.min(0.25, Math.max(0, (now - lastFrameMs) / 1000));
      lastFrameMs = now;
      const show = timecodeShowRef.current;

      if (timecodeSyncTrack && audioEngine.getSource() === 'file' && audioEngine.getIsPlaying()) {
        localHead = audioEngine.getPlaybackProgress().currentTime;
      } else {
        localHead += dt;
      }

      const loopStart =
        timecodeLoop && typeof show.loopStartSec === 'number'
          ? Math.max(0, Math.min(show.durationSec - 0.5, show.loopStartSec))
          : 0;
      const loopEnd =
        timecodeLoop && typeof show.loopEndSec === 'number'
          ? Math.max(loopStart + 0.5, Math.min(show.durationSec, show.loopEndSec))
          : show.durationSec;

      if (localHead >= loopEnd) {
        if (timecodeLoop) {
          localHead = loopStart;
          timecodeLastStepRef.current = loopStart - 0.01;
          if (timecodeSyncTrack && audioEngine.getSource() === 'file') {
            audioEngine.seekTo(loopStart);
          }
          if (loopStart > 0.01) {
            const loopFrame = evaluateTimecodeFrameAtTime(
              show,
              loopStart,
              liveConsoleRef.current,
              blocksRef.current
            );
            handleLiveConsoleChange({
              ...loopFrame.patch,
              blockFxOverrides: loopFrame.blockFxOverrides,
            });
            if (loopFrame.ledUseMedia !== undefined) {
              handleChangeLedConfig({ useMedia: loopFrame.ledUseMedia });
            }
          }
        } else {
          localHead = show.durationSec;
          timecodePlayheadRef.current = localHead;
          const endFrame = evaluateTimecodeFrameAtTime(
            show,
            localHead,
            liveConsoleRef.current,
            blocksRef.current
          );
          handleChangeConsole({
            blockFxOverrides: endFrame.blockFxOverrides,
            flamesBurst: Boolean(endFrame.patch.flamesBurst),
            flameCannonHold: Boolean(endFrame.patch.flameCannonHold),
            cryoBurst: Boolean(endFrame.patch.cryoBurst),
            sparksBurst: Boolean(endFrame.patch.sparksBurst),
          });
          setTimecodePlayhead(localHead);
          setTimecodePlaying(false);
          return;
        }
      }

      const prevStep = timecodeLastStepRef.current;
      const hits = findTriggeredCuesInStep(show.cues, prevStep, localHead);
      timecodeLastStepRef.current = localHead;
      for (const cue of hits) {
        if (cue.targetBlockId) continue; // Per-piece clips are evaluated strictly by active span below
        if (
          isTrackActiveInShow(show, cue.track) &&
          !isZoneMutedInShow(show, getCueZoneKey(cue))
        ) {
          executeTimelineCue(cue, { skipAutoReset: true });
        }
      }

      const currLive = liveConsoleRef.current;
      const frame = evaluateTimecodeFrameAtTime(
        show,
        localHead,
        currLive,
        blocksRef.current
      );
      const hasBlockOverrides = Object.keys(frame.blockFxOverrides).length > 0;
      const hadStaleBlockOverrides =
        !hasBlockOverrides && Object.keys(currLive.blockFxOverrides ?? {}).length > 0;
      const globalHoldDiffers =
        Boolean(frame.patch.flamesBurst) !== Boolean(currLive.flamesBurst) ||
        Boolean(frame.patch.flameCannonHold) !== Boolean(currLive.flameCannonHold) ||
        Boolean(frame.patch.cryoBurst) !== Boolean(currLive.cryoBurst) ||
        Boolean(frame.patch.sparksBurst) !== Boolean(currLive.sparksBurst);

      if (hasBlockOverrides || hadStaleBlockOverrides || globalHoldDiffers) {
        const runtimePatch: Partial<ConsoleState> = {};
        if (hasBlockOverrides || hadStaleBlockOverrides) {
          runtimePatch.blockFxOverrides = frame.blockFxOverrides;
        }
        if (frame.patch.masterPower) runtimePatch.masterPower = true;
        if (frame.patch.flamesBurst !== undefined) runtimePatch.flamesBurst = frame.patch.flamesBurst;
        if (frame.patch.flameCannonHold !== undefined) {
          runtimePatch.flameCannonHold = frame.patch.flameCannonHold;
        }
        if (frame.patch.cryoBurst !== undefined) runtimePatch.cryoBurst = frame.patch.cryoBurst;
        if (frame.patch.sparksBurst !== undefined) runtimePatch.sparksBurst = frame.patch.sparksBurst;
        const anyPyroFiring =
          Boolean(runtimePatch.flamesBurst) ||
          Boolean(runtimePatch.flameCannonHold) ||
          Boolean(runtimePatch.cryoBurst) ||
          Boolean(runtimePatch.sparksBurst) ||
          Object.values(frame.blockFxOverrides).some(
            (cfg) => cfg && cfg.enabled !== false && (cfg.pyroMode === 'active' || cfg.pyroMode === 'pulse')
          );
        if (anyPyroFiring) {
          runtimePatch.masterPower = true;
          if ((currLive.masterDimmer ?? 1) < 0.25) {
            runtimePatch.masterDimmer = 0.95;
          }
        }
        if (frame.ledUseMedia !== undefined) {
          handleChangeLedConfig({ useMedia: frame.ledUseMedia });
        }
        handleLiveConsoleChange(runtimePatch);
      }

      timecodePlayheadRef.current = localHead;
      setTimecodePlayhead(localHead);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timecodePlaying, timecodeLoop, timecodeSyncTrack, audioEngine, executeTimelineCue]);

  const clearTimecodeTimersAndFades = useCallback(() => {
    if (cueFadeRafRef.current !== null) {
      cancelAnimationFrame(cueFadeRafRef.current);
      cueFadeRafRef.current = null;
    }
    for (const timerId of timecodeBurstTimersRef.current) {
      window.clearTimeout(timerId);
    }
    timecodeBurstTimersRef.current = [];
  }, []);

  const handleTimelinePlayPause = useCallback(() => {
    const next = !timecodePlayingRef.current;
    timecodePlayingRef.current = next;
    if (timecodeSyncTrack && audioEngine.getSource() === 'file') {
      if (next && !audioEngine.getIsPlaying()) {
        audioEngine.seekTo(timecodePlayheadRef.current);
        audioEngine.togglePlayPause();
      } else if (!next && audioEngine.getIsPlaying()) {
        audioEngine.togglePlayPause();
      }
    }
    setTimecodePlaying(next);
  }, [timecodeSyncTrack, audioEngine]);

  const handleTimelineStop = useCallback(() => {
    clearTimecodeTimersAndFades();
    timecodePlayingRef.current = false;
    timecodePlayheadRef.current = 0;
    setTimecodePlaying(false);
    setTimecodePlayhead(0);
    timecodeLastStepRef.current = -1;
    if (timecodeSyncTrack && audioEngine.getSource() === 'file') {
      if (audioEngine.getIsPlaying()) audioEngine.togglePlayPause();
      audioEngine.seekTo(0);
    }
    handleChangeConsole({
      blockFxOverrides: {},
      flamesBurst: false,
      flameCannonHold: false,
      cryoBurst: false,
      sparksBurst: false,
    });
  }, [clearTimecodeTimersAndFades, timecodeSyncTrack, audioEngine, handleChangeConsole]);

  const handleTimelineSeek = useCallback(
    (sec: number) => {
      const clamped = Math.max(0, Math.min(timecodeShowRef.current.durationSec, sec));
      timecodePlayheadRef.current = clamped;
      setTimecodePlayhead(clamped);
      timecodeLastStepRef.current = clamped;
      if (timecodeSyncTrack && audioEngine.getSource() === 'file') {
        audioEngine.seekTo(clamped);
      }
      if (!timecodePlayingRef.current) {
        const evaluated = evaluateTimecodeFrameAtTime(
          timecodeShowRef.current,
          clamped,
          liveConsoleRef.current,
          blocksRef.current
        );
        handlePreviewTimelinePatch(evaluated.patch, evaluated.ledUseMedia);
      }
    },
    [timecodeSyncTrack, audioEngine, handlePreviewTimelinePatch]
  );

  const handleQuickPlacePyroStage = useCallback(() => {
    const baseZ = 4;
    const fxLayout: Array<{ type: VoxelBlock['type']; gx: number; gy: number; gz: number }> = [
      { type: 'flame_jet', gx: -5, gy: 0, gz: baseZ },
      { type: 'flame_jet', gx: 5, gy: 0, gz: baseZ },
      { type: 'flame_cannon', gx: -3, gy: 0, gz: baseZ },
      { type: 'flame_cannon', gx: 3, gy: 0, gz: baseZ },
      { type: 'cryo_jet', gx: -7, gy: 0, gz: baseZ },
      { type: 'cryo_jet', gx: 7, gy: 0, gz: baseZ },
      { type: 'spark_fountain', gx: -1, gy: 0, gz: baseZ },
      { type: 'spark_fountain', gx: 1, gy: 0, gz: baseZ },
    ];
    commitBlocks((prev) => {
      const occupied = new Set(prev.map((b) => `${b.type}@${b.gx},${b.gy},${b.gz}`));
      const additions: VoxelBlock[] = [];
      for (const spec of fxLayout) {
        const key = `${spec.type}@${spec.gx},${spec.gy},${spec.gz}`;
        if (!occupied.has(key)) {
          additions.push({
            id: `fx-${spec.type}-${spec.gx}-${Date.now().toString(36)}`,
            type: spec.type,
            gx: spec.gx,
            gy: spec.gy,
            gz: spec.gz,
            rotY: 0,
          });
        }
      }
      if (additions.length === 0) return null;
      return [...prev, ...additions];
    });
    handleChangeConsole({ masterPower: true });
    flashStatus('Added Fire, Cryo & Sparks FX rig to front stage');
  }, [commitBlocks, handleChangeConsole, flashStatus]);

  const {
    recorderOpen,
    setRecorderOpen,
    isRecording,
    recordingSeconds,
    recorderLastMsg,
    recorderError,
    handleStartRecording,
    handleStopRecording,
    handleCaptureSnapshot,
  } = useShowRecorder({
    stageCanvasHandleRef,
    audioEngine,
    activeProjectName,
    hudHidden,
    setHudHidden,
    flashStatus,
  });

  const {
    midiOpen,
    setMidiOpen,
    midiConnected,
    midiDevices,
    midiError,
    midiBindings,
    midiLearningAction,
    setMidiLearningAction,
    lastMidiLabel,
    handleConnectMidi,
    resetMidiBindings,
    testMidiAction,
  } = useWebMidiController({
    consoleStateRef,
    handleLiveConsoleChange,
    handleChangeConsole,
    handleTogglePower,
    triggerMomentaryBurst,
    handleGoCueStep,
    handleToggleAutoDj,
    flashStatus,
  });

  midiOpenRef.current = midiOpen;
  recorderOpenRef.current = recorderOpen;

  const dmxBridge = useDmxBridge({
    blocks,
    consoleState,
    consoleStateRef: liveConsoleRef,
  });

  // Poll AudioEngine metrics in standalone desktop Live Console mode (when StageCanvas is unmounted)
  useEffect(() => {
    if (!showFullConsole || isMobileViewport) return;
    if (!consoleState.autoDjEnabled && !audioStatus.isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.1, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const metrics = audioEngine.getMetrics(dt);
      audioMetricsRef.current = metrics;
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [showFullConsole, isMobileViewport, consoleState.autoDjEnabled, audioStatus.isPlaying, audioEngine]);

  const activeCueName = useMemo(() => {
    const active = consoleState.savedCues.find(
      (c) => c.id === consoleState.activeCueId && c.occupied
    );
    return active ? active.name : null;
  }, [consoleState.savedCues, consoleState.activeCueId]);

  return (
    <div
      className={
        isDisplayMode || showFullConsole || useRemoteTrackpadDeck || clientPreviewMode
          ? 'fixed inset-0 w-screen h-dvh bg-black text-slate-100 overflow-hidden'
          : 'w-screen h-dvh flex flex-col bg-black text-slate-100 overflow-hidden'
      }
    >
      <audio ref={remoteAudioElRef} autoPlay playsInline className="hidden" />
      {!isDisplayMode && !showFullConsole && !useRemoteTrackpadDeck && !clientPreviewMode && (
        <>
          <AnnouncementBanner message={announcement} appTheme={appTheme} compact />
          <TopBar
            mode={mode}
            masterPower={consoleState.masterPower}
            onTogglePower={handleTogglePower}
            onChangeMode={handleChangeMode}
            dualRole={dualRole}
            dualStatus={dualStatus}
            dualRoomCode={dualRoomCode}
            onOpenDualScreen={() => setDualModalOpen(true)}
            onOpenSaveProject={handleOpenSaveProject}
            onOpenLoadProject={handleOpenLoadProject}
            onDownloadSingleHtml={handleDownloadSingleHtml}
            isPackagingZip={isPackagingZip}
            onDownloadSourceZip={handleDownloadSourceZip}
            audioStatus={audioStatus}
            onUploadMusic={handleUploadMusic}
            onToggleAudioPlayPause={handleToggleAudioPlayPause}
            onStopAudio={handleStopAudio}
            djBrandText={consoleState.logoLasText}
            onChangeDjBrand={(text) => handleChangeConsole({ logoLasText: text })}
            ambientMusicEnabled={appAudioSettings.ambientMusicEnabled}
            ambientVolume={appAudioSettings.ambientVolume}
            onToggleAmbientMusic={handleToggleAmbientMusic}
            onChangeAmbientVolume={handleChangeAmbientVolume}
            crowdSfxEnabled={appAudioSettings.crowdSfxEnabled}
            crowdSfxVolume={appAudioSettings.crowdSfxVolume}
            onToggleCrowdSfx={() => handleToggleCrowdSfx()}
            onChangeCrowdSfxVolume={handleChangeCrowdSfxVolume}
            onOpenHome={() => setHomeDashboardOpen(true)}
            onOpenSettings={() => {
              setSettingsInitialTab('general');
              setSettingsDrawerOpen(true);
            }}
            onOpenTimeline={() => setTimecodeOpen((v) => !v)}
            timelineOpen={timecodeOpen}
            onOpenCueProgrammer={() => setCueProgrammerOpen(true)}
            onOpenStagePlot={() => setStagePlotOpen(true)}
            onOpenRecorder={() => setRecorderOpen(true)}
            onOpenMidi={() => setMidiOpen(true)}
            onEnterClientPreview={handleEnterClientPreview}
            midiConnectedCount={midiDevices.length}
            isRecording={isRecording}
            recordingSeconds={recordingSeconds}
            onStopRecording={() => {
              void handleStopRecording();
            }}
            isAdminUnlocked={isAdminUnlocked}
            onOpenAdmin={isAdminUnlocked ? onOpenAdmin : undefined}
            onOpenSupport={onOpenSupport}
            onLogoTap={onLogoTap}
          />
        </>
      )}

      {showFullConsole ? (
        /* TRUE FULLSCREEN LIVE MODE (100vw x 100dvh, Editor Toolbars Hidden) */
        <main className="fixed inset-0 h-dvh w-screen overflow-hidden bg-[#edf1f7] text-slate-900">
          <LiveConsoleDeck
            consoleState={consoleState}
            blocks={blocks}
            onBatchUpdateBlockCalibrations={handleBatchUpdateBlockCalibrations}
            onChangeConsole={handleChangeConsole}
            onLiveChangeConsole={handleLiveConsoleChange}
            onTogglePower={handleTogglePower}
            activeCamPreset={activeCamPreset}
            onSelectCameraPreset={handleSelectCameraPreset}
            onLoadCue={handleLoadCue}
            onSaveCue={handleSaveCue}
            placedControlHubs={placedControlHubs}
            ledConfig={ledConfig}
            ledMediaState={ledMediaState}
            vjStreamStatus={vjStreamStatus}
            vjStreamCode={vjStreamCode}
            vjStreamError={vjStreamError}
            onChangeLedConfig={handleChangeLedConfig}
            onUploadLedMedia={handleUploadLedMedia}
            onClearLedMedia={handleClearLedMedia}
            onConnectVjStream={handleConnectVjStream}
            onDisconnectVjStream={handleDisconnectVjStream}
            audioStatus={audioStatus}
            playbackCurrentTime={playbackProgress.currentTime}
            playbackDuration={playbackProgress.duration}
            soundOutput={soundOutput}
            onUploadMusic={handleUploadMusic}
            onToggleAudioPlayPause={handleToggleAudioPlayPause}
            onSeekAudio={handleSeekAudio}
            onChangeSoundOutput={handleChangeSoundOutput}
            crowdSfxEnabled={appAudioSettings.crowdSfxEnabled}
            crowdSfxVolume={appAudioSettings.crowdSfxVolume}
            onToggleCrowdSfx={() => handleToggleCrowdSfx()}
            onChangeCrowdSfxVolume={handleChangeCrowdSfxVolume}
            onToggleAutoDj={handleToggleAutoDj}
            onToggleSystemAudio={() => {
              void handleToggleSystemAudio();
            }}
            audioMetricsRef={audioMetricsRef}
            mobilePreviewOpen={mobilePreviewOpen}
            onToggleMobilePreview={() => setMobilePreviewOpen((v) => !v)}
            mobilePreviewNode={
              isMobileViewport && mobilePreviewOpen && !(timecodeOpen && !isDisplayMode && !isRecording) ? (
                <StageCanvas
                  compactPreview
                  displayPureMode={false}
                  mode="console"
                  blocks={blocks}
                  selectedBlockType={selectedBlockType}
                  stageConfig={stageConfig}
                  ledConfig={ledConfig}
                  trussConfig={trussConfig}
                  workLightEnabled={false}
                  smartSnapEnabled={smartSnapEnabled}
                  buildRotX={buildRotX}
                  buildRotY={buildRotY}
                  buildRotZ={buildRotZ}
                  buildPitchFlip={buildPitchFlip}
                  eraserMode={false}
                  selectMode={false}
                  selectedBlockIds={[]}
                  selectedFxBlockId={null}
                  consoleState={consoleState}
                  liveConsoleRef={liveConsoleRef}
                  cameraPresetRequest={cameraPresetRequest}
                  audioEngine={audioEngine}
                  ledMediaManager={ledMediaManager}
                  remoteAudioRef={remoteAudioRef}
                  remoteBeatTriggerRef={remoteBeatTriggerRef}
                  onPlaceBlock={handlePlaceBlock}
                  onDeleteBlock={handleDeleteBlock}
                  onToggleSelectBlock={handleToggleSelectBlock}
                  onAudioMetricsFrame={handleAudioMetricsFrame}
                  onAutoDjDrop={handleAutoDjDrop}
                  onAutoDjBpmChange={handleAutoDjBpmChange}
                />
              ) : null
            }
            onOpenSaveProject={handleOpenSaveProject}
            onOpenLoadProject={handleOpenLoadProject}
            onOpenStageSets={() => {
              setSavedProjects(loadSavedProjects());
              setStageSetsModalOpen(true);
            }}
            dualRole={dualRole}
            dualStatus={dualStatus}
            dualRoomCode={dualRoomCode}
            isControllerLinked={isControllerLinked}
            onOpenDualScreen={() => setDualModalOpen(true)}
            onResyncStage={handleResyncStage}
            onDisconnectDual={handleDisconnectDual}
            onChangeMode={handleChangeMode}
            onOpenHome={() => {
              handleChangeMode('builder');
              setHomeDashboardOpen(true);
            }}
            onOpenCamPathSetup={() => setCamPathModalOpen(true)}
            cueFadeSec={cueFadeSec}
            onChangeCueFadeSec={setCueFadeSec}
            onGoNextCue={() => handleGoCueStep(1)}
            onGoPrevCue={() => handleGoCueStep(-1)}
            onOpenTimeline={() => setTimecodeOpen(true)}
            onOpenCueProgrammer={() => setCueProgrammerOpen(true)}
            onOpenMidi={() => setMidiOpen(true)}
            onOpenRecorder={() => setRecorderOpen(true)}
            onEnterClientPreview={handleEnterClientPreview}
            isRecording={isRecording}
          />

          {statusMessage && (
            <div
              style={{ bottom: 'max(10px, env(safe-area-inset-bottom, 0px))' }}
              className="fixed left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-lg bg-white/95 border border-slate-300 text-xs font-semibold text-slate-800 pointer-events-none whitespace-nowrap max-w-[92vw] truncate shadow-lg"
            >
              {statusMessage}
            </div>
          )}
        </main>
      ) : (
        /* 3D BUILDER / FX RIG SETUP / PURE STAGE DISPLAY */
        <main
          data-clean-cinema={isDisplayMode ? (cleanCinemaMode ? 'true' : 'false') : undefined}
          className={
            isDisplayMode || useRemoteTrackpadDeck || clientPreviewMode
              ? 'fixed inset-0 w-screen h-dvh overflow-hidden bg-black'
              : 'relative flex-1 min-h-0 overflow-hidden bg-black'
          }
        >
          {useRemoteTrackpadDeck ? (
            <ChunkLoadBoundary
              appTheme={appTheme}
              quietModalFallback
              onBack={() => setRemoteLocal3dPreview(true)}
            >
              <Suspense fallback={null}>
                <RemoteTrackpadDeck
                  blocks={blocks}
                  selectedBlockType={selectedBlockType}
                  stageConfig={stageConfig}
                  ledConfig={ledConfig}
                  trussConfig={trussConfig}
                  buildRotY={buildRotY}
                  workLightEnabled={workLightEnabled}
                  smartSnapEnabled={smartSnapEnabled}
                  mirrorBuild={mirrorBuild}
                  eraserMode={eraserMode}
                  selectMode={selectMode}
                  selectedBlockIds={selectedBlockIds}
                  canUndo={undoStack.length > 0}
                  canRedo={redoStack.length > 0}
                  dualRoomCode={dualRoomCode}
                  masterPower={consoleState.masterPower}
                  activeCamPreset={activeCamPreset}
                  cinemaOrbit={Boolean(consoleState.cinemaOrbit)}
                  builderFloorMode={consoleState.builderFloorMode ?? 'cad_grid'}
                  cadOutlinesEnabled={consoleState.cadOutlinesEnabled ?? true}
                  onSelectBlockType={handleSelectBlockType}
                  onChangeStageConfig={handleChangeStageConfig}
                  onChangeLedConfig={handleChangeLedConfig}
                  onChangeTrussConfig={handleChangeTrussConfig}
                  onTogglePower={handleTogglePower}
                  onToggleWorkLight={handleToggleWorkLight}
                  onToggleSmartSnap={handleToggleSmartSnap}
                  onToggleMirrorBuild={() => setMirrorBuild((v) => !v)}
                  onToggleEraser={handleToggleEraser}
                  onToggleSelectMode={handleToggleSelectMode}
                  onRotate45={handleRotate45}
                  onCyclePitchFlip={handleCyclePitchFlip}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onDuplicateGroup={handleDuplicateGroup}
                  onDeleteSelected={handleDeleteSelected}
                  onNudgeGroup={handleNudgeGroup}
                  onSelectAll={handleSelectAll}
                  onDeselectAll={handleDeselectAll}
                  onSelectCameraPreset={handleSelectCameraPreset}
                  onToggleCinemaOrbit={handleToggleCinemaOrbit}
                  onToggleBuilderFloorMode={() => {
                    const nextMode =
                      (consoleState.builderFloorMode ?? 'cad_grid') === 'venue_floor'
                        ? 'cad_grid'
                        : 'venue_floor';
                    try {
                      localStorage.setItem('beyond3d_builder_floor_mode', nextMode);
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ builderFloorMode: nextMode });
                  }}
                  onToggleCadOutlines={() => {
                    const current = consoleState.cadOutlinesEnabled ?? true;
                    const next = !current;
                    try {
                      localStorage.setItem('beyond3d_cad_outlines', next ? 'true' : 'false');
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ cadOutlinesEnabled: next });
                  }}
                  onOpenStageSets={() => setStageSetsModalOpen(true)}
                  onSaveStage={handleOpenSaveProject}
                  onLoadStage={handleOpenLoadProject}
                  onOpenDualScreen={() => setDualModalOpen(true)}
                  onOpenHome={() => setHomeDashboardOpen(true)}
                  onChangeMode={handleChangeMode}
                  onSwitchToBlueprint={() => setRemotePadView('blueprint')}
                  onSwitchTo3dPeek={() => setRemoteLocal3dPreview(true)}
                  onRemoteCursorMove={(nx, ny, visible, brushSelect) => {
                    peerManagerRef.current?.send({
                      type: 'REMOTE_CURSOR_MOVE',
                      nx,
                      ny,
                      visible,
                      ...(brushSelect ? { brushSelect: true } : {}),
                    });
                  }}
                  onRemoteCursorClick={(nx, ny, button) => {
                    peerManagerRef.current?.send({
                      type: 'REMOTE_CURSOR_CLICK',
                      nx,
                      ny,
                      button,
                    });
                  }}
                  onRemoteCameraOrbit={(delta) => {
                    peerManagerRef.current?.send({
                      type: 'REMOTE_CAMERA_ORBIT',
                      dAzimuth: delta.dAzimuth,
                      dPolar: delta.dPolar,
                      dZoom: delta.dZoom,
                      dPanX: delta.dPanX,
                      dPanY: delta.dPanY,
                    });
                  }}
                  activeTargetBlock={remoteActiveTargetBlock}
                  rfxWindowOpen={rfxWindowOpen}
                  onToggleRfx={handleToggleRfxWindow}
                  onApplyArrayRepeat={handleArrayRepeatBlock}
                />
              </Suspense>
            </ChunkLoadBoundary>
          ) : useRemoteBuilderPad ? (
            <ChunkLoadBoundary
              appTheme={appTheme}
              quietModalFallback
              onBack={() => setRemoteLocal3dPreview(true)}
            >
              <Suspense fallback={null}>
                <RemoteBuilderPad
                  blocks={blocks}
                  selectedBlockType={selectedBlockType}
                  stageConfig={stageConfig}
                  ledConfig={ledConfig}
                  trussConfig={trussConfig}
                  buildRotX={buildRotX}
                  buildRotY={buildRotY}
                  buildRotZ={buildRotZ}
                  eraserMode={eraserMode}
                  selectMode={selectMode}
                  selectedBlockIds={selectedBlockIds}
                  dualRoomCode={dualRoomCode}
                  masterPower={consoleState.masterPower}
                  activeCamPreset={activeCamPreset}
                  cinemaOrbit={Boolean(consoleState.cinemaOrbit)}
                  onTogglePower={handleTogglePower}
                  onSelectCameraPreset={handleSelectCameraPreset}
                  onToggleCinemaOrbit={handleToggleCinemaOrbit}
                  onPlaceBlock={handlePlaceBlock}
                  onDeleteBlock={handleDeleteBlock}
                  onToggleSelectBlock={handleToggleSelectBlock}
                  onMoveBlock={handleMoveBlock}
                  onSelectAll={handleSelectAll}
                  onDeselectAll={handleDeselectAll}
                  onEnable3dPeek={() => setRemoteLocal3dPreview(true)}
                  onSwitchToTrackpad={() => setRemotePadView('trackpad')}
                  onChangeMode={handleChangeMode}
                />
              </Suspense>
            </ChunkLoadBoundary>
          ) : timecodeOpen && !isDisplayMode && !isRecording ? (
            <div
              data-testid="tc-stage-suspended-backdrop"
              className="w-full h-full bg-[#0d1016]"
              aria-hidden="true"
            />
          ) : (
            <StageCanvas
              paused={(showIntro && !introFading) || homeDashboardOpen}
              displayPureMode={isDisplayMode}
              displayAllowBuilderScene={displayAllowBuilderScene}
              mode={displayAllowBuilderScene ? remoteControllerMode : isDisplayMode ? 'console' : mode}
              blocks={blocks}
              selectedBlockType={selectedBlockType}
              stageConfig={stageConfig}
              ledConfig={ledConfig}
              trussConfig={trussConfig}
              workLightEnabled={
                displayAllowBuilderScene
                  ? workLightEnabled
                  : isDisplayMode
                  ? false
                  : workLightEnabled
              }
              smartSnapEnabled={smartSnapEnabled}
              buildRotX={buildRotX}
              buildRotY={buildRotY}
              buildRotZ={buildRotZ}
              buildPitchFlip={buildPitchFlip}
              eraserMode={eraserMode}
              selectMode={selectMode}
              selectedBlockIds={selectedBlockIds}
              selectedFxBlockId={selectedFxBlockId}
              consoleState={consoleState}
              liveConsoleRef={liveConsoleRef}
              cameraPresetRequest={cameraPresetRequest}
              audioEngine={audioEngine}
              ledMediaManager={ledMediaManager}
              remoteAudioRef={remoteAudioRef}
              remoteBeatTriggerRef={remoteBeatTriggerRef}
              onPlaceBlock={handlePlaceBlock}
              onDeleteBlock={handleDeleteBlock}
              onToggleSelectBlock={handleToggleSelectBlock}
              onSelectFxBlock={handleCanvasSelectFxBlock}
              onCanvasDoubleTap={() => {
                if (isDisplayMode) {
                  setCleanCinemaMode((prev) => !prev);
                }
              }}
              onAudioMetricsFrame={handleAudioMetricsFrame}
              onAutoDjDrop={handleAutoDjDrop}
              onAutoDjBpmChange={handleAutoDjBpmChange}
              layerVisibility={layerVisibility}
              layerLocks={layerLocks}
              gizmoEnabled={gizmoEnabled}
              gizmoMode={gizmoMode}
              onMoveBlock={handleMoveBlock}
              onRotateBlock={handleRotateBlock}
              graphicsQuality={graphicsQuality}
              customLogoVersion={customLogoVersion}
              canvasHandleRef={stageCanvasHandleRef}
              anchorBlockId={
                mode === 'builder' && !timecodeOpen && !useRemoteTrackpadDeck && !hudHidden
                  ? activeAnchorBlockId
                  : null
              }
              anchorContainerRef={anchorContainerRef}
              rfxEditingActive={mode === 'builder' && rfxWindowOpen}
              onSelectAnchorBlock={handleSelectAnchorBlock}
            />
          )}

          {isDisplayMode && displayAllowBuilderScene && (
            <RemoteDisplayCursorOverlay
              visible={remoteCursorOverlay.visible}
              nx={remoteCursorOverlay.nx}
              ny={remoteCursorOverlay.ny}
              clickSeq={remoteCursorOverlay.clickSeq}
              clickButton={remoteCursorOverlay.clickButton}
              controllerMode={remoteControllerMode}
              selectedBlockType={selectedBlockType}
              eraserMode={eraserMode}
              selectMode={selectMode}
              hoverInfo={remoteCursorOverlay.hoverInfo}
            />
          )}

          {isDisplayMode ? (
            /* PURE STAGE DISPLAY OVERLAY (Double-tap canvas toggles 100% UI-free Clean Cinema Mode) */
            !cleanCinemaMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    handleDisconnectDual();
                    setHomeDashboardOpen(true);
                  }}
                  title={t.homeBtn}
                  aria-label={t.homeBtn}
                  className={`fixed safe-area-top-left z-30 flex items-center gap-1 px-2.5 h-7 rounded-lg bg-black/70 hover:bg-black/90 border border-cyan-400/50 text-[11px] font-display font-bold text-cyan-100 hover:text-white shadow-lg transition-opacity duration-300 cursor-pointer whitespace-nowrap pointer-events-auto ${
                    badgeFaded ? 'opacity-40 hover:opacity-100' : 'opacity-95'
                  }`}
                >
                  <Home className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                  <span className="uppercase">{t.homeBtn}</span>
                </button>
                <div className="fixed safe-area-top-right z-30 flex items-center gap-1.5 pointer-events-auto">
                <div
                  className={`px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-cyan-400/40 text-[11px] font-mono-tabular text-cyan-200 shadow-lg transition-opacity duration-700 ${
                    badgeFaded ? 'opacity-0 pointer-events-none' : 'opacity-100'
                  }`}
                >
                  ROOM <span className="font-bold text-white tracking-widest">{dualRoomCode || '----'}</span>
                  <span className="ml-1.5 text-[10px] text-slate-300">
                    {dualStatus === 'connected'
                      ? '· Linked'
                      : dualStatus === 'initializing'
                      ? '· Starting'
                      : dualStatus === 'error'
                      ? '· Reconnecting'
                      : '· Listening'}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleToggleCinemaOrbit}
                  aria-pressed={consoleState.cinemaOrbit}
                  title="Cinema Camera Orbit"
                  className={`px-2 py-1 rounded-lg backdrop-blur-sm border text-[10px] font-semibold transition-all duration-300 cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    consoleState.cinemaOrbit
                      ? 'bg-cyan-500/25 border-cyan-400/60 text-cyan-100 shadow-[0_0_12px_rgba(34,211,238,0.22)]'
                      : 'bg-black/45 hover:bg-black/80 border-white/15 text-slate-300 hover:text-white'
                  } ${badgeFaded ? 'opacity-30 hover:opacity-100' : 'opacity-85 hover:opacity-100'}`}
                >
                  <span aria-hidden="true">🎬</span>
                  <span>Cinema Camera Orbit</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenSaveProject}
                  title="Save or Sync Stage to Remote"
                  className={`px-2 py-1 rounded-lg backdrop-blur-sm border bg-black/50 hover:bg-emerald-500/25 border-emerald-400/40 text-[10px] font-semibold text-emerald-200 hover:text-white transition-opacity duration-300 cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    badgeFaded ? 'opacity-30 hover:opacity-100' : 'opacity-90'
                  }`}
                >
                  <span aria-hidden="true">💾</span>
                  <span>Save / Sync</span>
                </button>

                <button
                  type="button"
                  onClick={handleDisconnectDual}
                  title="Exit Stage Display Mode"
                  className={`px-2 py-1 rounded-lg bg-black/50 hover:bg-black/85 border border-white/15 text-[10px] font-semibold text-slate-300 hover:text-white transition-opacity duration-300 cursor-pointer ${
                    badgeFaded ? 'opacity-35 hover:opacity-100' : 'opacity-90'
                  }`}
                >
                  Exit
                </button>
              </div>

              {statusMessage && (
                <div className="fixed top-12 left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-md bg-black/85 border border-cyan-400/40 text-xs text-cyan-200 pointer-events-none">
                  {statusMessage}
                </div>
              )}

                {!stageAudioUnmuted && (
                  <button
                    type="button"
                    onClick={handleUnmuteStageAudio}
                    className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide shadow-[0_8px_28px_rgba(251,191,36,0.45)] border border-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    🔊 Unmute Stage Audio
                  </button>
                )}
              </>
            )
          ) : clientPreviewMode ? (
            <ClientPreviewOverlay
              projectName={activeProjectName || 'CDBPRO Mainstage'}
              djBrandText={consoleState.logoLasText || 'CDBPRO'}
              activeCueName={activeCueName}
              cinemaOrbit={Boolean(consoleState.cinemaOrbit)}
              onToggleCinemaOrbit={handleToggleCinemaOrbit}
              onGoNextCue={() => handleGoCueStep(1)}
              onExit={handleExitClientPreview}
            />
          ) : (
            <>
              {!useRemoteBuilderPad && (
                <CameraBar
                  activePreset={activeCamPreset}
                  onSelectPreset={handleSelectCameraPreset}
                  showCinemaOrbit={true}
                  cinemaOrbit={consoleState.cinemaOrbit}
                  onToggleCinemaOrbit={handleToggleCinemaOrbit}
                  onOpenCamPathSetup={() => setCamPathModalOpen(true)}
                  onEnterClientPreview={handleEnterClientPreview}
                />
              )}

              {isControllerLinked && mode === 'builder' && remoteLocal3dPreview && (
                <button
                  type="button"
                  onClick={() => setRemoteLocal3dPreview(false)}
                  className="pointer-events-auto fixed right-2 top-[calc(env(safe-area-inset-top,0px)+52px)] z-30 h-8 px-2.5 rounded-xl bg-slate-900/95 hover:bg-slate-800 border border-cyan-400/50 text-[11px] font-display font-bold text-cyan-200 shadow-lg cursor-pointer"
                >
                  ⌨ Trackpad / Pad
                </button>
              )}

              {mode === 'builder' && !timecodeOpen && !useRemoteTrackpadDeck && (
                <BuilderOverlay
                  selectedBlockType={selectedBlockType}
                  stageConfig={stageConfig}
                  ledConfig={ledConfig}
                  trussConfig={trussConfig}
                  workLightEnabled={workLightEnabled}
                  smartSnapEnabled={smartSnapEnabled}
                  masterPower={consoleState.masterPower}
                  ledMediaState={ledMediaState}
                  buildRotX={buildRotX}
                  buildRotY={buildRotY}
                  buildRotZ={buildRotZ}
                  buildPitchFlip={buildPitchFlip}
                  onSetBuildRotation={handleSetBuildRotation}
                  eraserMode={eraserMode}
                  selectMode={selectMode}
                  selectedCount={selectedBlockIds.length}
                  selectedRotation={selectedRotation}
                  blockCount={blocks.length}
                  crowdCount={crowdCount}
                  canUndo={undoStack.length > 0}
                  canRedo={redoStack.length > 0}
                  statusMessage={statusMessage}
                  onSelectBlockType={handleSelectBlockType}
                  onChangeStageConfig={handleChangeStageConfig}
                  onChangeLedConfig={handleChangeLedConfig}
                  onChangeTrussConfig={handleChangeTrussConfig}
                  onToggleWorkLight={handleToggleWorkLight}
                  onToggleSmartSnap={handleToggleSmartSnap}
                  onUploadLedMedia={handleUploadLedMedia}
                  onClearLedMedia={handleClearLedMedia}
                  onRotate45={handleRotate45}
                  onCyclePitchFlip={handleCyclePitchFlip}
                  onFillArenaCrowd={handleFillArenaCrowd}
                  onClearCrowd={handleClearCrowd}
                  onUndo={handleUndo}
                  onRedo={handleRedo}
                  onToggleEraser={handleToggleEraser}
                  onToggleSelectMode={handleToggleSelectMode}
                  onSelectAll={handleSelectAll}
                  onDeselectAll={handleDeselectAll}
                  rfxWindowOpen={rfxWindowOpen}
                  onOpenRfxForSelected={() => handleToggleRfxWindow()}
                  onNudgeGroup={handleNudgeGroup}
                  onRotateGroup90={handleRotateGroup90}
                  onRotateSelectedAxis={handleRotateGroupAxis}
                  onSetSelectedRotation={handleSetSelectedRotation}
                  onDuplicateGroup={handleDuplicateGroup}
                  onDeleteSelected={handleDeleteSelected}
                  onClearAll={handleClearAll}
                  onSaveStage={handleOpenSaveProject}
                  onLoadStage={handleOpenLoadProject}
                  onOpenStageSets={() => setStageSetsModalOpen(true)}
                  floorPreset={consoleState.floorPreset ?? 'arena_marley'}
                  builderFloorMode={consoleState.builderFloorMode ?? 'cad_grid'}
                  cadOutlinesEnabled={consoleState.cadOutlinesEnabled ?? mode === 'builder'}
                  skyMood={consoleState.skyMood ?? 'night'}
                  laserOcclusion={consoleState.laserOcclusion !== false}
                  hudHidden={hudHidden}
                  onToggleHudHidden={() => setHudHidden((prev) => !prev)}
                  onFireFireworks={() =>
                    handleChangeConsole({
                      fireworksSeq: (consoleState.fireworksSeq ?? 0) + 1,
                    })
                  }
                  onToggleBuilderFloorMode={() => {
                    const nextMode =
                      (consoleState.builderFloorMode ?? 'cad_grid') === 'venue_floor'
                        ? 'cad_grid'
                        : 'venue_floor';
                    try {
                      localStorage.setItem('beyond3d_builder_floor_mode', nextMode);
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ builderFloorMode: nextMode });
                  }}
                  onToggleCadOutlines={() => {
                    const current = consoleState.cadOutlinesEnabled ?? mode === 'builder';
                    const next = !current;
                    try {
                      localStorage.setItem('beyond3d_cad_outlines', next ? 'true' : 'false');
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ cadOutlinesEnabled: next });
                  }}
                  onApplyStageLabLook={() => {
                    try {
                      localStorage.setItem('beyond3d_floor_preset', 'parking_tarmac');
                      localStorage.setItem('beyond3d_sky_mood', 'stage_lab_sunset');
                      localStorage.setItem('beyond3d_builder_floor_mode', 'venue_floor');
                      localStorage.setItem('beyond3d_cad_outlines', 'true');
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({
                      floorPreset: 'parking_tarmac',
                      skyMood: 'stage_lab_sunset',
                      builderFloorMode: 'venue_floor',
                      cadOutlinesEnabled: true,
                    });
                  }}
                  onChangeFloorPreset={(nextFloor) => {
                    try {
                      localStorage.setItem('beyond3d_floor_preset', nextFloor);
                      localStorage.setItem('beyond3d_builder_floor_mode', 'venue_floor');
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ floorPreset: nextFloor, builderFloorMode: 'venue_floor' });
                  }}
                  onChangeSkyMood={(nextSky) => {
                    try {
                      localStorage.setItem('beyond3d_sky_mood', nextSky);
                    } catch {
                      // ignore quota
                    }
                    handleChangeConsole({ skyMood: nextSky });
                  }}
                  onToggleLaserOcclusion={() =>
                    handleChangeConsole({ laserOcclusion: consoleState.laserOcclusion === false })
                  }
                  venueSurrounding={consoleState.venueSurrounding ?? 'none'}
                  timeOfDay={consoleState.timeOfDay ?? 1}
                  autoSunsetCycle={Boolean(consoleState.autoSunsetCycle)}
                  wristbandMode={consoleState.wristbandMode ?? 'off'}
                  goboPattern={consoleState.goboPattern ?? 'none'}
                  waterfallPyroActive={Boolean(consoleState.waterfallPyroActive)}
                  arenaBalloonsActive={Boolean(consoleState.arenaBalloonsActive)}
                  kineticWaveActive={Boolean(consoleState.kineticWaveActive)}
                  projectionMapping={Boolean(consoleState.projectionMapping)}
                  multiCamAuto={Boolean(consoleState.multiCamAuto)}
                  fpvDroneCam={Boolean(consoleState.fpvDroneCam)}
                  spatialAudioEnabled={Boolean(consoleState.spatialAudioEnabled)}
                  shareCopied={shareCopied}
                  onPatchAtmosphere={(patch) => {
                    if (patch.venueSurrounding) {
                      try {
                        localStorage.setItem('beyond3d_venue_surrounding', patch.venueSurrounding);
                      } catch {
                        // ignore quota
                      }
                    }
                    handleChangeConsole(patch);
                  }}
                  onTriggerStreamers={() =>
                    handleChangeConsole({
                      streamersSeq: (consoleState.streamersSeq ?? 0) + 1,
                    })
                  }
                  onShareStageLink={handleShareStageLink}
                  mirrorBuild={mirrorBuild}
                  onToggleMirrorBuild={() => setMirrorBuild((v) => !v)}
                  gizmoEnabled={gizmoEnabled}
                  onToggleGizmo={() => setGizmoEnabled((v) => !v)}
                  gizmoMode={gizmoMode}
                  onChangeGizmoMode={setGizmoMode}
                  layerVisibility={layerVisibility}
                  layerLocks={layerLocks}
                  layerCounts={layerCounts}
                  onToggleLayerVisible={handleToggleLayerVisible}
                  onToggleLayerLock={handleToggleLayerLock}
                  onShowAllLayers={handleShowAllLayers}
                  customGlbAssets={customGlbAssets}
                  activeGlbId={activeGlbId}
                  onImportGlb={(f) => {
                    void handleImportGlb(f);
                  }}
                  onSelectGlbForPlace={handleSelectGlbForPlace}
                  customLogoName={customLogoName}
                  onImportLogo={(f) => {
                    void handleImportLogo(f);
                  }}
                  onClearLogo={handleClearLogo}
                  catalogFocusRequest={catalogFocusRequest}
                  dualRole={dualRole}
                  dualStatus={dualStatus}
                  dualRoomCode={dualRoomCode}
                  onOpenDualScreen={() => setDualModalOpen(true)}
                  onOpenTimeline={() => setTimecodeOpen(true)}
                  onChangeMode={handleChangeMode}
                  remotePadActive={useRemoteBuilderPad}
                />
              )}

              {mode === 'builder' &&
                !isDisplayMode &&
                !hudHidden &&
                !timecodeOpen && (
                  <>
                    {!useRemoteBuilderPad && (
                      <FloatingPieceActions
                        anchorContainerRef={anchorContainerRef}
                        anchorBlock={activeAnchorBlock}
                        rfxWindowOpen={rfxWindowOpen}
                        onToggleRfx={handleToggleRfxWindow}
                        onApplyArrayRepeat={handleArrayRepeatBlock}
                        onDismissAnchor={() => handleSelectAnchorBlock(null)}
                      />
                    )}
                    <RfxPieceWindow
                      open={rfxWindowOpen}
                      block={rfxTargetBlock}
                      blocks={blocks}
                      selectedBlockIds={selectedBlockIds}
                      consoleState={consoleState}
                      ledConfig={ledConfig}
                      ledMediaState={ledMediaState}
                      onClose={handleCloseRfxWindow}
                      onUpdateBlockCalibration={handleUpdateBlockCalibration}
                      onBatchUpdateBlockCalibrations={handleBatchUpdateBlockCalibrations}
                      onUpdateBlockFxConfig={handleUpdateBlockFxConfig}
                      onBatchUpdateBlockFxConfig={handleBatchUpdateBlockFxConfig}
                      onApplyRfxToSameType={handleApplyRfxToSameType}
                      onChangeConsole={handleChangeConsole}
                      onChangeLedConfig={handleChangeLedConfig}
                      onUploadLedMedia={handleUploadLedMedia}
                      onClearLedMedia={handleClearLedMedia}
                      onAddBackstageMortars={handleAddBackstageMortars}
                      onFireFireworks={() =>
                        handleChangeConsole({
                          masterPower: true,
                          fireworksSeq: (consoleState.fireworksSeq ?? 0) + 1,
                        })
                      }
                    />
                  </>
                )}

              {noLauncherPromptOpen && countFireworkLaunchers(blocks) === 0 && (
                <div
                  role="alert"
                  aria-label="No fireworks launchers placed on stage"
                  className={`fixed left-1/2 -translate-x-1/2 z-40 w-[min(580px,94vw)] rounded-xl bg-white/98 border border-amber-300 shadow-2xl px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                    mode === 'builder' ? 'top-24 sm:top-[106px]' : 'top-14'
                  }`}
                >
                  <div className="flex items-start gap-2 min-w-0">
                    <Flame className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex flex-col gap-0.5 min-w-0">
                      <span className="text-xs font-display font-bold text-slate-900">
                        No Fireworks Launchers on Stage
                      </span>
                      <span className="text-[11px] text-slate-600 leading-snug">
                        Fireworks only launch from placed Mortar Racks, Mine Pods, Fan Matrices, or Truss Pods.
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleAddBackstageMortars(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add 2 Mortars & Fire</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleJumpToFireworksCatalog}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-800 text-[11px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-sky-600" />
                      <span>Lighting & FX</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setNoLauncherPromptOpen(false)}
                      aria-label="Dismiss fireworks notice"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {mode !== 'builder' && statusMessage && (
                <div
                  className={`fixed left-1/2 -translate-x-1/2 z-40 px-3 py-1 rounded-lg bg-white/95 border border-slate-300 text-xs font-semibold text-slate-800 pointer-events-none whitespace-nowrap max-w-[92vw] truncate shadow-lg ${
                    mode === 'console' ? 'bottom-3' : 'top-24 sm:top-20'
                  }`}
                >
                  {statusMessage}
                </div>
              )}
            </>
          )}
        </main>
      )}

      {dualModalOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setDualModalOpen(false)}
        >
          <Suspense fallback={null}>
            <DualScreenModal
              open={dualModalOpen}
              role={dualRole}
              status={dualStatus}
              roomCode={dualRoomCode}
              error={dualError}
              onClose={() => setDualModalOpen(false)}
              onStartDisplay={handleStartDisplayHost}
              onConnectController={handleConnectController}
              onDisconnect={handleDisconnectDual}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {projectModalOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setProjectModalOpen(false)}
        >
          <Suspense fallback={null}>
            <ProjectManagerModal
              open={projectModalOpen}
              initialTab={projectModalTab}
              projects={savedProjects}
              activeProjectId={activeProjectId}
              activeProjectName={activeProjectName}
              currentBlockCount={blocks.length}
              dualRole={dualRole}
              dualStatus={dualStatus}
              dualRoomCode={dualRoomCode}
              onClose={() => setProjectModalOpen(false)}
              onSaveProject={handleSaveProject}
              onLoadProject={handleLoadProject}
              onDeleteProject={handleDeleteProject}
              onExportCurrentJson={handleExportCurrentJson}
              onExportProjectJson={handleExportProjectJson}
              onImportProjectJson={handleImportProjectJson}
              onSyncStageToRemote={handleSyncStageToRemote}
              onOpenStageSets={() => {
                setProjectModalOpen(false);
                setSavedProjects(loadSavedProjects());
                setStageSetsModalOpen(true);
              }}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {stageSetsModalOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setStageSetsModalOpen(false)}
        >
          <Suspense fallback={null}>
            <StageSetsModal
              open={stageSetsModalOpen}
              currentBlockCount={blocks.length}
              customSets={customStageSets}
              savedProjects={savedProjects}
              activeProjectId={activeProjectId}
              onClose={() => setStageSetsModalOpen(false)}
              onSelectTemplate={handleSelectStageTemplate}
              onSelectCustomSet={handleSelectCustomStageSet}
              onImportCustomSet={handleImportCustomStageSet}
              onDeleteCustomSet={handleDeleteCustomStageSet}
              onExportTemplate={handleExportStageTemplate}
              onExportCustomSet={handleExportCustomStageSet}
              onExportSavedProject={handleExportSavedProjectAsStageSet}
              onSelectSavedProject={handleLoadProject}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {camPathModalOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setCamPathModalOpen(false)}
        >
          <Suspense fallback={null}>
            <CinemaPathPanel
              isOpen={camPathModalOpen}
              cinemaPath={consoleState.cinemaPath}
              cinemaOrbit={consoleState.cinemaOrbit}
              onChangePath={handleChangeCinemaPath}
              onLaunchFlight={handleLaunchCinemaFlight}
              onStopFlight={handleStopCinemaFlight}
              onClose={() => setCamPathModalOpen(false)}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {homeDashboardOpen && !showIntro && !isDisplayMode && !showFullConsole && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setHomeDashboardOpen(false)}
        >
          <Suspense fallback={null}>
            <HomeDashboardModal
              open={homeDashboardOpen && !showIntro && !isDisplayMode && !showFullConsole}
              appTheme={appTheme}
              onChangeAppTheme={handleChangeAppTheme}
              blocks={blocks}
              blockCount={blocks.length}
              savedProjects={savedProjects}
              shareCopied={shareCopied}
              onShareStageLink={handleShareStageLink}
              onClose={() => setHomeDashboardOpen(false)}
              onEnterBuilder={() => {
                setHomeDashboardOpen(false);
                handleChangeMode('builder');
              }}
              onOpenTimecodeTimeline={() => {
                setHomeDashboardOpen(false);
                setTimecodeOpen(true);
              }}
              onQuickLoadTemplate={(templateId) => {
                setHomeDashboardOpen(false);
                handleSelectStageTemplate(templateId);
              }}
              onResumeSavedProject={(project) => {
                setHomeDashboardOpen(false);
                handleLoadProject(project);
              }}
              onOpenStageSets={() => {
                setHomeDashboardOpen(false);
                setSavedProjects(loadSavedProjects());
                setStageSetsModalOpen(true);
              }}
              onEnterLiveConsole={() => {
                setHomeDashboardOpen(false);
                handleChangeMode('console');
              }}
              onOpenUserGuide={() => {
                setSettingsInitialTab('guide');
                setSettingsDrawerOpen(true);
              }}
              onOpenCatalogBook={() => {
                setHomeDashboardOpen(false);
                setCatalogBookOpen(true);
              }}
              onOpenSettings={() => {
                setSettingsInitialTab('general');
                setSettingsDrawerOpen(true);
              }}
              onReturnToLanding={() => {
                ambientAudio.stop(100);
                handleStopAudio();
                onReturnToLanding();
              }}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {catalogBookOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setCatalogBookOpen(false)}
        >
          <Suspense fallback={null}>
            <EquipmentCatalogBookModal
              open={catalogBookOpen}
              appTheme={appTheme}
              onClose={() => setCatalogBookOpen(false)}
              onSelectPiece={(piece) => {
                setCatalogBookOpen(false);
                setSelectedBlockType(piece);
                setEraserMode(false);
                setSelectMode(false);
                const meta = CATALOG_ITEMS.find((item) => item.type === piece);
                if (meta) {
                  setCatalogFocusRequest((prev) => ({
                    seq: (prev?.seq ?? 0) + 1,
                    category: meta.category,
                    subGroup: meta.subGroup ?? 'All',
                    openLibrary: false,
                    searchQuery: '',
                  }));
                }
                handleChangeMode('builder');
              }}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {settingsDrawerOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setSettingsDrawerOpen(false)}
        >
          <Suspense fallback={null}>
            <AppSettingsDrawer
              open={settingsDrawerOpen}
              initialTab={settingsInitialTab}
              appTheme={appTheme}
              supportEmail={supportEmail}
              onChangeAppTheme={handleChangeAppTheme}
              startupSoundEnabled={appAudioSettings.startupSoundEnabled}
              ambientMusicEnabled={appAudioSettings.ambientMusicEnabled}
              ambientVolume={appAudioSettings.ambientVolume}
              crowdSfxEnabled={appAudioSettings.crowdSfxEnabled}
              crowdSfxVolume={appAudioSettings.crowdSfxVolume}
              autoDjDropMacrosEnabled={consoleState.autoDjDropMacrosEnabled !== false}
              onClose={() => setSettingsDrawerOpen(false)}
              onToggleStartupSound={(next) =>
                setAppAudioSettings((prev) => ({ ...prev, startupSoundEnabled: next }))
              }
              onPreviewWelcomeSound={() => {
                void triggerWelcomeIntro(true);
                flashStatus(t.welcomeChimeReady);
              }}
              onToggleAmbientMusic={(next) => {
                if (next) void ambientAudio.start(appAudioSettings.ambientVolume);
                else ambientAudio.stop(350);
                setAppAudioSettings((prev) => ({ ...prev, ambientMusicEnabled: next }));
              }}
              onChangeAmbientVolume={handleChangeAmbientVolume}
              onToggleCrowdSfx={(next) => handleToggleCrowdSfx(next)}
              onChangeCrowdSfxVolume={handleChangeCrowdSfxVolume}
              onToggleAutoDjDrops={(next) =>
                handleChangeConsole({ autoDjDropMacrosEnabled: next })
              }
              onOpenStageSets={() => {
                setHomeDashboardOpen(false);
                setSavedProjects(loadSavedProjects());
                setStageSetsModalOpen(true);
              }}
              onGoToLiveConsole={() => {
                setHomeDashboardOpen(false);
                handleChangeMode('console');
              }}
              floorPreset={consoleState.floorPreset ?? 'arena_marley'}
              skyMood={consoleState.skyMood ?? 'night'}
              laserOcclusion={consoleState.laserOcclusion !== false}
              cadOutlinesEnabled={consoleState.cadOutlinesEnabled ?? mode === 'builder'}
              onChangeFloorPreset={(nextFloor) => {
                try {
                  localStorage.setItem('beyond3d_floor_preset', nextFloor);
                } catch {
                  // ignore
                }
                handleChangeConsole({ floorPreset: nextFloor });
              }}
              onChangeSkyMood={(nextSky) => {
                try {
                  localStorage.setItem('beyond3d_sky_mood', nextSky);
                } catch {
                  // ignore
                }
                handleChangeConsole({ skyMood: nextSky });
              }}
              onToggleLaserOcclusion={(next) => handleChangeConsole({ laserOcclusion: next })}
              onToggleCadOutlines={(next) => {
                try {
                  localStorage.setItem('beyond3d_cad_outlines', next ? 'true' : 'false');
                } catch {
                  // ignore
                }
                handleChangeConsole({ cadOutlinesEnabled: next });
              }}
              onApplyStageLabLook={() => {
                try {
                  localStorage.setItem('beyond3d_floor_preset', 'parking_tarmac');
                  localStorage.setItem('beyond3d_sky_mood', 'stage_lab_sunset');
                  localStorage.setItem('beyond3d_builder_floor_mode', 'venue_floor');
                  localStorage.setItem('beyond3d_cad_outlines', 'true');
                } catch {
                  // ignore quota
                }
                handleChangeConsole({
                  floorPreset: 'parking_tarmac',
                  skyMood: 'stage_lab_sunset',
                  builderFloorMode: 'venue_floor',
                  cadOutlinesEnabled: true,
                });
              }}
              graphicsQuality={graphicsQuality}
              onChangeGraphicsQuality={handleChangeGraphicsQuality}
              onOpenStagePlot={() => setStagePlotOpen(true)}
              onOpenMidi={() => setMidiOpen(true)}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {timecodeOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setTimecodeOpen(false)}
        >
          <Suspense fallback={null}>
            <TimecodeTimelineModal
              open={timecodeOpen}
              show={timecodeShow}
              blocks={blocks}
              consoleState={consoleState}
              ledUseMedia={ledConfig.useMedia}
              playheadSec={timecodePlayhead}
              isPlaying={timecodePlaying}
              loopEnabled={timecodeLoop}
              syncWithTrack={timecodeSyncTrack}
              hasAudioTrack={audioStatus.source === 'file'}
              trackName={audioStatus.trackName}
              waveformBars={waveformBars}
              isRecording={isRecording}
              onClose={() => {
                clearTimecodeTimersAndFades();
                timecodePlayingRef.current = false;
                setTimecodePlaying(false);
                if (timecodeSyncTrack && audioEngine.getSource() === 'file' && audioEngine.getIsPlaying()) {
                  audioEngine.togglePlayPause();
                }
                handleChangeConsole({
                  blockFxOverrides: {},
                  flamesBurst: false,
                  flameCannonHold: false,
                  cryoBurst: false,
                  sparksBurst: false,
                });
                setTimecodeOpen(false);
              }}
              onChangeShow={setTimecodeShow}
              onPlayPause={handleTimelinePlayPause}
              onStop={handleTimelineStop}
              onSeek={handleTimelineSeek}
              onToggleLoop={() => setTimecodeLoop((v) => !v)}
              onToggleSyncWithTrack={() => setTimecodeSyncTrack((v) => !v)}
              onFireCueNow={executeTimelineCue}
              onPreviewPatch={handlePreviewTimelinePatch}
              onQuickPlacePyro={handleQuickPlacePyroStage}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {stagePlotOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setStagePlotOpen(false)}
        >
          <Suspense fallback={null}>
            <StagePlotModal
              open={stagePlotOpen}
              blocks={blocks}
              projectName={activeProjectName || 'BEYOND3D Mainstage'}
              djName={consoleState.logoLasText || 'BEYOND3D'}
              onClose={() => setStagePlotOpen(false)}
              onImportBlocks={(imported) => {
                if (imported.length === 0) return;
                commitBlocks((prev) => [...prev, ...imported]);
                flashStatus(`Imported ${imported.length} fixture(s) into stage`);
              }}
              onUpdateBlocks={commitBlocks}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {midiOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => {
            setMidiLearningAction(null);
            setMidiOpen(false);
          }}
        >
          <Suspense fallback={null}>
            <MidiMapperModal
              open={midiOpen}
              connectedDevices={midiDevices}
              midiError={midiError}
              midiConnected={midiConnected}
              bindings={midiBindings}
              learningAction={midiLearningAction}
              lastMidiMessageLabel={lastMidiLabel}
              onClose={() => {
                setMidiLearningAction(null);
                setMidiOpen(false);
              }}
              onConnectMidi={() => {
                void handleConnectMidi();
              }}
              onStartLearn={setMidiLearningAction}
              onResetDefaults={resetMidiBindings}
              onTestAction={testMidiAction}
              dmxBridge={dmxBridge}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}

      {cueProgrammerOpen && (
        <CueProgrammerModal
          open={cueProgrammerOpen}
          projectName={activeProjectName || 'CDBPRO Mainstage'}
          cues={consoleState.savedCues}
          activeCueId={consoleState.activeCueId}
          defaultFadeSec={cueFadeSec}
          onChangeDefaultFadeSec={setCueFadeSec}
          onClose={() => setCueProgrammerOpen(false)}
          onLoadCue={handleLoadCue}
          onSaveCue={handleSaveCue}
          onAddCue={handleAddCue}
          onClearCue={handleClearCue}
          onReplaceCues={handleReplaceCues}
          onGoNextCue={() => handleGoCueStep(1)}
          onGoPrevCue={() => handleGoCueStep(-1)}
        />
      )}

      {recorderOpen && (
        <ChunkLoadBoundary
          appTheme={appTheme}
          quietModalFallback
          onBack={() => setRecorderOpen(false)}
        >
          <Suspense fallback={null}>
            <ShowRecorderModal
              open={recorderOpen}
              isRecording={isRecording}
              recordingSeconds={recordingSeconds}
              lastSavedMessage={recorderLastMsg}
              errorMessage={recorderError}
              onClose={() => setRecorderOpen(false)}
              onStartRecording={handleStartRecording}
              onStopRecording={() => {
                void handleStopRecording();
              }}
              onCaptureSnapshot={(scale) => {
                void handleCaptureSnapshot(scale);
              }}
            />
          </Suspense>
        </ChunkLoadBoundary>
      )}


      {showIntro && (
        <IntroSplashScreen
          onUserInteract={() => {
            void triggerWelcomeIntro(false);
          }}
          onFadeStart={() => {
            setIntroFading(true);
            void triggerWelcomeIntro(false);
          }}
          onComplete={() => setShowIntro(false)}
        />
      )}
    </div>
  );
}

export default StudioWorkspaceApp;
