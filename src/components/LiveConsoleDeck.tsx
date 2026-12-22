import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  CloudFog,
  Crosshair,
  Eye,
  EyeOff,
  Film,
  Flame,
  FolderOpen,
  Home,
  Landmark,
  Lightbulb,
  ListMusic,
  LogOut,
  Maximize2,
  Mic,
  Minimize2,
  MonitorSpeaker,
  Music,
  Pause,
  Play,
  Power,
  Radio,
  RefreshCw,
  RotateCw,
  Save,
  Settings,
  Smartphone,
  Sparkles,
  Speaker,
  TrendingUp,
  Type,
  Upload,
  Usb,
  Video,
  Volume2,
  VolumeX,
  Wifi,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { LED_MEDIA_FILE_ACCEPT, formatMediaFileSize } from '../utils/ledMediaHelpers';
import { FADE_TIME_OPTIONS } from '../utils/builderProTools';
import {
  ESSENTIAL_LASER_PATTERNS,
  getLaserPatternCode,
  getLaserPatternLabel,
} from '../stage/laserPatterns';
import {
  COLOR_PALETTES,
  CONTROL_HUB_PRESETS,
  LASER_COLOR_BANKS,
  LED_COLOR_BANKS,
  LIGHT_COLOR_BANKS,
  type AppMode,
  type AudioMetrics,
  type AudioStatus,
  type BeamLightColorBankId,
  type CameraPresetId,
  type ConsoleState,
  type ControlSystemId,
  type ControllerSoundOutput,
  type CueSnapshot,
  type FixtureCalibration,
  type LaserColorBankId,
  type LedMediaState,
  type LedWallColorBankId,
  type LedWallConfig,
  type VjStreamStatus,
  type VoxelBlock,
} from '../types/stage';
import { HOME_AIM_RESET_PATCH } from '../stage/fxSetupHelpers';
import { ensureDmxGroupsActiveMap, resolveDmxGroupDefs } from '../stage/dmxGroups';
import { computeTapTempoBpm } from '../stage/laserOcclusion';
import type { DualConnectionStatus, DualScreenRole } from '../sync/DualScreenPeer';
import { DmxGroupManagerModal } from './DmxGroupManagerModal';
import { LiveAudioMeters } from './LiveAudioMeters';
import {
  enterLandscapeFullscreen,
  exitLandscapeFullscreen,
  formatFullscreenLabel,
  isNativeFullscreenActive,
  isPortraitViewport,
} from '../utils/landscapeFullscreen';

interface LiveConsoleDeckProps {
  consoleState: ConsoleState;
  onChangeConsole: (patch: Partial<ConsoleState>) => void;
  onLiveChangeConsole?: (patch: Partial<ConsoleState>) => void;
  onTogglePower: () => void;
  activeCamPreset?: CameraPresetId;
  onSelectCameraPreset?: (id: CameraPresetId) => void;
  onOpenCamPathSetup?: () => void;
  onLoadCue?: (cue: CueSnapshot) => void;
  onSaveCue?: (slotId: number, name: string) => void;
  placedControlHubs?: ControlSystemId[];
  // LED Video Wall Media & Live VJ Stream (PeerJS)
  ledConfig: LedWallConfig;
  ledMediaState: LedMediaState;
  vjStreamStatus: VjStreamStatus;
  vjStreamCode: string;
  vjStreamError: string | null;
  onChangeLedConfig: (patch: Partial<LedWallConfig>) => void;
  onUploadLedMedia: (file: File) => void;
  onClearLedMedia?: () => void;
  onConnectVjStream: (code: string) => void;
  onDisconnectVjStream: () => void;
  // Track Deck
  audioStatus: AudioStatus;
  playbackCurrentTime: number;
  playbackDuration: number;
  soundOutput: ControllerSoundOutput;
  onUploadMusic: (file: File) => void;
  onToggleAudioPlayPause: () => void;
  onSeekAudio: (seconds: number) => void;
  onChangeSoundOutput: (next: ControllerSoundOutput) => void;
  crowdSfxEnabled?: boolean;
  crowdSfxVolume?: number;
  onToggleCrowdSfx?: () => void;
  onChangeCrowdSfxVolume?: (vol: number) => void;
  // Auto-DJ Mic Sync & Mobile 3D Preview
  onToggleAutoDj?: () => void;
  onToggleSystemAudio?: () => void;
  audioMetricsRef?: React.RefObject<AudioMetrics | null>;
  mobilePreviewOpen?: boolean;
  onToggleMobilePreview?: () => void;
  mobilePreviewNode?: React.ReactNode;
  // Project Manager
  onOpenSaveProject: () => void;
  onOpenLoadProject: () => void;
  onOpenStageSets?: () => void;
  // Dual Screen & Navigation
  dualRole: DualScreenRole;
  dualStatus: DualConnectionStatus;
  dualRoomCode: string;
  isControllerLinked: boolean;
  onOpenDualScreen: () => void;
  onResyncStage: () => void;
  onDisconnectDual: () => void;
  onChangeMode?: (mode: AppMode) => void;
  onOpenHome?: () => void;
  // Cue Fade & Pro Tools Shortcuts
  cueFadeSec?: number;
  onChangeCueFadeSec?: (sec: number) => void;
  onGoNextCue?: () => void;
  onGoPrevCue?: () => void;
  onOpenTimeline?: () => void;
  onOpenCueProgrammer?: () => void;
  onOpenMidi?: () => void;
  onOpenRecorder?: () => void;
  onEnterClientPreview?: () => void;
  isRecording?: boolean;
  blocks?: VoxelBlock[];
  onBatchUpdateBlockCalibrations?: (updates: Record<string, Partial<FixtureCalibration>>) => void;
}

const LASER_COLOR_SWATCHES: LaserColorBankId[] = [
  'toxic_green',
  'crimson_red',
  'royal_blue',
  'cyber_cyan',
  'uv_purple',
  'gold',
  'white',
];

const LIGHT_COLOR_SWATCHES: BeamLightColorBankId[] = [
  'pure_white',
  'warm_tungsten',
  'ice_blue',
  'deep_red',
  'electric_purple',
  'amber',
  'cyan',
  'color_chase',
];

const LED_COLOR_SWATCHES: LedWallColorBankId[] = [
  'original',
  'cyber_cyan',
  'crimson_red',
  'toxic_green',
  'electric_purple',
  'pure_white',
  'gold',
  'rgb_spectrum',
];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface VerticalFaderProps {
  label: string;
  value: number;
  accentHex: string;
  onChange: (next: number) => void;
  onLiveChange?: (next: number) => void;
}

const VerticalFader: React.FC<VerticalFaderProps> = ({
  label,
  value,
  accentHex,
  onChange,
  onLiveChange,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const capRef = useRef<HTMLDivElement | null>(null);
  const pctRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const latestValRef = useRef(value);

  const applyDomVisual = (val: number) => {
    const pct = Math.round(val * 100);
    if (pctRef.current) pctRef.current.textContent = `${pct}%`;
    if (fillRef.current) fillRef.current.style.height = `${pct}%`;
    if (capRef.current) capRef.current.style.top = `calc((1 - ${val}) * (100% - 14px) + 7px)`;
    if (trackRef.current) trackRef.current.setAttribute('aria-valuenow', String(pct));
  };

  useEffect(() => {
    if (!draggingRef.current) {
      latestValRef.current = value;
      applyDomVisual(value);
    }
  }, [value]);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.height <= 0) return;
    const usable = Math.max(1, rect.height - 14);
    const ratio = 1 - (clientY - (rect.top + 7)) / usable;
    const clamped = Number(Math.max(0, Math.min(1, ratio)).toFixed(3));
    latestValRef.current = clamped;
    applyDomVisual(clamped);
    (onLiveChange ?? onChange)(clamped);
  };

  const pct = Math.round(value * 100);

  return (
    <div className="h-full min-h-0 flex flex-col items-center gap-1 select-none">
      <div
        ref={pctRef}
        className="w-full py-0.5 rounded-md bg-white border border-slate-200 font-mono-tabular text-[8.5px] sm:text-[9.5px] font-bold text-slate-800 text-center shrink-0 leading-tight shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
      >
        {pct}%
      </div>

      <div
        ref={trackRef}
        onPointerDown={(e) => {
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromClientY(e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          updateFromClientY(e.clientY);
        }}
        onPointerUp={() => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          onChange(latestValRef.current);
        }}
        onPointerCancel={() => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          onChange(latestValRef.current);
        }}
        role="slider"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(1, Number((value + 0.05).toFixed(3))));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(0, Number((value - 0.05).toFixed(3))));
          }
        }}
        className="relative flex-1 min-h-[44px] w-full max-w-[42px] rounded-xl bg-slate-100/90 border border-slate-200 shadow-inner flex items-center justify-center touch-none cursor-ns-resize overflow-hidden hover:border-slate-300 transition-colors"
      >
        <div className="absolute inset-y-2 left-1 flex flex-col justify-between pointer-events-none">
          {[0, 1, 2, 3, 4].map((t) => (
            <span key={t} className="w-1 h-px bg-slate-300" />
          ))}
        </div>
        <div className="absolute inset-y-2 right-1 flex flex-col justify-between pointer-events-none">
          {[0, 1, 2, 3, 4].map((t) => (
            <span key={t} className="w-1 h-px bg-slate-300" />
          ))}
        </div>

        <div className="relative w-1.5 h-[calc(100%-14px)] rounded-full bg-slate-200 overflow-hidden pointer-events-none">
          <div
            ref={fillRef}
            className="absolute inset-x-0 bottom-0 rounded-full"
            style={{
              height: `${pct}%`,
              background: accentHex,
            }}
          />
        </div>

        <div
          ref={capRef}
          className="absolute left-0.5 right-0.5 h-3.5 lg:h-4 -translate-y-1/2 rounded-lg bg-white border border-slate-300 shadow-[0_3px_10px_rgba(15,23,42,0.16)] flex items-center justify-center pointer-events-none"
          style={{
            top: `calc((1 - ${value}) * (100% - 14px) + 7px)`,
          }}
        >
          <span
            className="w-3.5 lg:w-4 h-[2.5px] rounded-full"
            style={{ background: accentHex }}
          />
        </div>
      </div>

      <span className="font-display text-[7px] lg:text-[9.5px] font-semibold tracking-tighter lg:tracking-tight text-slate-600 whitespace-nowrap shrink-0 max-w-full truncate leading-tight">
        {label}
      </span>
    </div>
  );
};

export const LiveConsoleDeck: React.FC<LiveConsoleDeckProps> = ({
  consoleState,
  onChangeConsole,
  onLiveChangeConsole,
  onTogglePower,
  activeCamPreset,
  onSelectCameraPreset,
  onLoadCue,
  onSaveCue,
  ledConfig,
  ledMediaState,
  vjStreamStatus,
  vjStreamCode,
  vjStreamError,
  onChangeLedConfig,
  onUploadLedMedia,
  onClearLedMedia,
  onConnectVjStream,
  onDisconnectVjStream,
  audioStatus,
  playbackCurrentTime,
  playbackDuration,
  soundOutput,
  onUploadMusic,
  onToggleAudioPlayPause,
  onSeekAudio,
  onChangeSoundOutput,
  crowdSfxEnabled = true,
  crowdSfxVolume = 0.45,
  onToggleCrowdSfx,
  onChangeCrowdSfxVolume,
  onOpenSaveProject,
  onOpenLoadProject,
  onOpenStageSets,
  onToggleAutoDj,
  onToggleSystemAudio,
  audioMetricsRef,
  mobilePreviewOpen = false,
  onToggleMobilePreview,
  mobilePreviewNode,
  dualRole,
  dualStatus,
  dualRoomCode,
  isControllerLinked,
  onOpenDualScreen,
  onResyncStage,
  onDisconnectDual,
  onChangeMode,
  onOpenHome,
  onOpenCamPathSetup,
  placedControlHubs = [],
  cueFadeSec = 1.5,
  onChangeCueFadeSec,
  onGoNextCue,
  onGoPrevCue,
  onOpenTimeline,
  onOpenCueProgrammer,
  onOpenMidi,
  onOpenRecorder,
  onEnterClientPreview,
  isRecording = false,
  blocks = [],
  onBatchUpdateBlockCalibrations,
}) => {
  const { t, language } = useI18n();
  const isAr = language === 'ar';
  const [dmxManagerOpen, setDmxManagerOpen] = useState(false);
  const dmxGroupDefs = resolveDmxGroupDefs(consoleState);
  const sectionRef = useRef<HTMLElement | null>(null);
  const padRef = useRef<HTMLDivElement | null>(null);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const coordsRef = useRef<HTMLSpanElement | null>(null);
  const padDraggingRef = useRef(false);
  const latestPadRef = useRef({
    pan: consoleState.moverPanOffset,
    tilt: consoleState.moverTiltOffset,
  });
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const ledMediaInputRef = useRef<HTMLInputElement | null>(null);
  const [vjCodeInput, setVjCodeInput] = useState<string>(vjStreamCode || '');
  const [scrubbingTime, setScrubbingTime] = useState<number | null>(null);

  useEffect(() => {
    if (vjStreamCode) setVjCodeInput(vjStreamCode);
  }, [vjStreamCode]);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [immersiveFallback, setImmersiveFallback] = useState<boolean>(false);
  const [isPortrait, setIsPortrait] = useState<boolean>(() =>
    typeof window !== 'undefined' ? isPortraitViewport(window.innerWidth, window.innerHeight) : false
  );
  const [rotateHintDismissed, setRotateHintDismissed] = useState<boolean>(false);
  const [cueSaveArmed, setCueSaveArmed] = useState<boolean>(false);

  // Show Macro: 4-second Build-Up state, Heavy Drop burst timer, Mega Smoke & Fireworks flash, HOME glide
  const [buildupActive, setBuildupActive] = useState<boolean>(false);
  const [buildupProgress, setBuildupProgress] = useState<number>(0);
  const [homeRamping, setHomeRamping] = useState<boolean>(false);
  const [dropFlashActive, setDropFlashActive] = useState<boolean>(false);
  const [fwFlashActive, setFwFlashActive] = useState<boolean>(false);
  const [tapFlash, setTapFlash] = useState<boolean>(false);
  const tapTimestampsRef = useRef<number[]>([]);
  const tapFlashTimerRef = useRef<number | null>(null);
  const buildupRafRef = useRef<number | null>(null);
  const homeRampRafRef = useRef<number | null>(null);
  const buildupDownTimeRef = useRef<number>(0);
  const buildupWasActiveAtDownRef = useRef<boolean>(false);
  const megaSmokeDownTimeRef = useRef<number>(0);
  const megaSmokeWasActiveRef = useRef<boolean>(false);
  const dropTimerRef = useRef<number | null>(null);
  const fwTimerRef = useRef<number | null>(null);
  const consoleStateLatestRef = useRef<ConsoleState>(consoleState);
  consoleStateLatestRef.current = consoleState;

  const liveChange = onLiveChangeConsole ?? onChangeConsole;
  const handleTapTempo = () => {
    const now = performance.now();
    const prev = tapTimestampsRef.current;
    const pruned = prev.length > 0 && now - prev[prev.length - 1] > 2100 ? [] : prev.slice(-7);
    pruned.push(now);
    tapTimestampsRef.current = pruned;
    setTapFlash(true);
    if (tapFlashTimerRef.current !== null) window.clearTimeout(tapFlashTimerRef.current);
    tapFlashTimerRef.current = window.setTimeout(() => setTapFlash(false), 120);
    const bpm = computeTapTempoBpm(pruned, 60, 200);
    if (bpm !== null) {
      onChangeConsole({
        tiltBeatBpm: bpm,
        autoDjDetectedBpm: bpm,
      });
    }
  };
  const hasAudioTrack = audioStatus.source === 'file' && Boolean(audioStatus.trackName);
  const displayTime = scrubbingTime !== null ? scrubbingTime : playbackCurrentTime;
  const maxDuration = playbackDuration > 0 ? playbackDuration : 100;

  const anyLaserActive =
    consoleState.activeGroups.allLasers ||
    consoleState.activeGroups.ivlCurtains ||
    consoleState.activeGroups.skyLasers ||
    consoleState.activeGroups.beamBars;

  useEffect(() => {
    const syncFsState = () => {
      const active = isNativeFullscreenActive(document as Parameters<typeof isNativeFullscreenActive>[0]);
      setIsFullscreen(active);
      if (active) setImmersiveFallback(false);
      else setRotateHintDismissed(false);
    };
    const syncOrientation = () => {
      const portrait = isPortraitViewport(window.innerWidth, window.innerHeight);
      setIsPortrait(portrait);
      if (!portrait) setRotateHintDismissed(false);
    };
    syncOrientation();
    document.addEventListener('fullscreenchange', syncFsState);
    document.addEventListener('webkitfullscreenchange', syncFsState);
    window.addEventListener('resize', syncOrientation);
    window.addEventListener('orientationchange', syncOrientation);
    return () => {
      document.removeEventListener('fullscreenchange', syncFsState);
      document.removeEventListener('webkitfullscreenchange', syncFsState);
      window.removeEventListener('resize', syncOrientation);
      window.removeEventListener('orientationchange', syncOrientation);
    };
  }, []);

  const handleToggleFullscreen = async () => {
    const doc = document as Parameters<typeof exitLandscapeFullscreen>[0];
    const screenObj = typeof window !== 'undefined' ? (window.screen as Parameters<typeof exitLandscapeFullscreen>[1]) : undefined;
    const currentlyActive = isNativeFullscreenActive(doc) || immersiveFallback;

    if (currentlyActive) {
      await exitLandscapeFullscreen(doc, screenObj);
      setImmersiveFallback(false);
      setRotateHintDismissed(false);
      return;
    }

    setRotateHintDismissed(false);
    const target = (sectionRef.current ?? document.documentElement) as Parameters<typeof enterLandscapeFullscreen>[0];
    const res = await enterLandscapeFullscreen(target, doc, screenObj);
    if (res.useFallback) {
      window.scrollTo(0, 1);
      setImmersiveFallback(true);
    }
  };

  const applyPadDomVisual = (pan: number, tilt: number) => {
    if (dotRef.current) {
      dotRef.current.style.left = `${(pan * 0.5 + 0.5) * 100}%`;
      dotRef.current.style.top = `${(tilt * 0.5 + 0.5) * 100}%`;
    }
    if (coordsRef.current) {
      coordsRef.current.textContent = `X:${Math.round(pan * 100)} Y:${Math.round(tilt * 100)}`;
    }
  };

  useEffect(() => {
    if (!padDraggingRef.current) {
      latestPadRef.current = {
        pan: consoleState.moverPanOffset,
        tilt: consoleState.moverTiltOffset,
      };
      applyPadDomVisual(consoleState.moverPanOffset, consoleState.moverTiltOffset);
    }
  }, [consoleState.moverPanOffset, consoleState.moverTiltOffset]);

  const updatePanTiltFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const pan = Number(((nx - 0.5) * 2).toFixed(2));
    const tilt = Number(((ny - 0.5) * 2).toFixed(2));
    latestPadRef.current = { pan, tilt };
    applyPadDomVisual(pan, tilt);
    liveChange({ moverPanOffset: pan, moverTiltOffset: tilt });
  };

  const handleToggleAllLasers = () => {
    const next = !anyLaserActive;
    onChangeConsole({
      activeGroups: {
        ...consoleState.activeGroups,
        allLasers: next,
        ivlCurtains: next,
        skyLasers: next,
        beamBars: next,
      },
    });
  };

  const handleMusicFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onUploadMusic(file);
    e.target.value = '';
  };

  const spreadValue = consoleState.beamSpread ?? 0.5;
  const rotateValue = consoleState.patternRotate ?? 0.0;
  const fullscreenActive = isFullscreen || immersiveFallback;
  const currentCamPreset = consoleState.activeCamPreset ?? activeCamPreset ?? 'front';

  const stopBuildupRamp = (commitFinal = true) => {
    if (buildupRafRef.current !== null) {
      cancelAnimationFrame(buildupRafRef.current);
      buildupRafRef.current = null;
    }
    setBuildupActive(false);
    setBuildupProgress(0);
    if (commitFinal) {
      const cur = consoleStateLatestRef.current;
      onChangeConsole({
        beamSpread: cur.beamSpread,
        beamZoom: cur.beamZoom,
        movementSpeed: cur.movementSpeed,
        patternRotate: cur.patternRotate,
        manualTiltHeight: cur.manualTiltHeight,
      });
    }
  };

  const startBuildupRamp = () => {
    if (buildupRafRef.current !== null) {
      cancelAnimationFrame(buildupRafRef.current);
      buildupRafRef.current = null;
    }
    const startSnap = consoleStateLatestRef.current;
    const startSpread = startSnap.beamSpread ?? 0.5;
    const startSpeed = startSnap.movementSpeed;
    const startRotate = startSnap.patternRotate ?? 0;
    const startTilt = startSnap.manualTiltHeight;
    const startAt = performance.now();
    const DURATION_MS = 4000;

    setBuildupActive(true);
    setBuildupProgress(0);

    const step = (now: number) => {
      const t = Math.min(1, (now - startAt) / DURATION_MS);
      const ease = t * (2 - t);
      const nextSpread = Number((startSpread + (0.12 - startSpread) * ease).toFixed(3));
      const nextZoom = Number((0.35 + nextSpread * 1.3).toFixed(3));
      const nextSpeed = Number((startSpeed + (0.96 - startSpeed) * ease).toFixed(3));
      const nextRotate = Number((startRotate + (0.72 - startRotate) * ease).toFixed(3));
      const nextTilt = Number((startTilt + (0.88 - startTilt) * ease).toFixed(3));

      setBuildupProgress(t);
      const patch: Partial<ConsoleState> = {
        beamSpread: nextSpread,
        beamZoom: nextZoom,
        movementSpeed: nextSpeed,
        patternRotate: nextRotate,
        manualTiltHeight: nextTilt,
      };

      if (t >= 1) {
        buildupRafRef.current = null;
        setBuildupActive(false);
        setBuildupProgress(1);
        onChangeConsole(patch);
        return;
      }

      liveChange(patch);
      buildupRafRef.current = requestAnimationFrame(step);
    };

    buildupRafRef.current = requestAnimationFrame(step);
  };

  const clearDropTimer = () => {
    if (dropTimerRef.current !== null) {
      window.clearTimeout(dropTimerRef.current);
      dropTimerRef.current = null;
    }
    setDropFlashActive(false);
  };

  const tiltSyncHoldTimerRef = useRef<number | null>(null);
  const tiltSyncHoldEngagedRef = useRef<boolean>(false);
  const tiltSyncPointerActiveRef = useRef<boolean>(false);

  const clearTiltSyncTimer = () => {
    if (tiltSyncHoldTimerRef.current !== null) {
      window.clearTimeout(tiltSyncHoldTimerRef.current);
      tiltSyncHoldTimerRef.current = null;
    }
  };

  const stopHomeRamp = () => {
    if (homeRampRafRef.current !== null) {
      cancelAnimationFrame(homeRampRafRef.current);
      homeRampRafRef.current = null;
    }
    setHomeRamping(false);
  };

  const handleHomeReset = () => {
    stopBuildupRamp(false);
    stopHomeRamp();
    const startSnap = consoleStateLatestRef.current;
    const startPan = startSnap.moverPanOffset ?? 0;
    const startTilt = startSnap.moverTiltOffset ?? 0;
    const startRotate = startSnap.patternRotate ?? 0;
    const startSpread = startSnap.beamSpread ?? 0.5;
    const startZoom = startSnap.beamZoom ?? 1.0;

    const alreadyHome =
      Math.abs(startPan - HOME_AIM_RESET_PATCH.moverPanOffset) < 0.005 &&
      Math.abs(startTilt - HOME_AIM_RESET_PATCH.moverTiltOffset) < 0.005 &&
      Math.abs(startRotate - HOME_AIM_RESET_PATCH.patternRotate) < 0.005 &&
      Math.abs(startSpread - HOME_AIM_RESET_PATCH.beamSpread) < 0.005;

    if (alreadyHome) {
      latestPadRef.current = { pan: 0, tilt: 0 };
      applyPadDomVisual(0, 0);
      onChangeConsole(HOME_AIM_RESET_PATCH);
      return;
    }

    const startAt = performance.now();
    const DURATION_MS = 340;
    setHomeRamping(true);

    const step = (now: number) => {
      const t = Math.min(1, (now - startAt) / DURATION_MS);
      const ease = 1 - Math.pow(1 - t, 3);
      if (t >= 1) {
        homeRampRafRef.current = null;
        setHomeRamping(false);
        latestPadRef.current = { pan: 0, tilt: 0 };
        applyPadDomVisual(0, 0);
        onChangeConsole(HOME_AIM_RESET_PATCH);
        return;
      }

      const nextPan = Number((startPan + (0 - startPan) * ease).toFixed(3));
      const nextTilt = Number((startTilt + (0 - startTilt) * ease).toFixed(3));
      const nextRotate = Number((startRotate + (0 - startRotate) * ease).toFixed(3));
      const nextSpread = Number((startSpread + (0.5 - startSpread) * ease).toFixed(3));
      const nextZoom = Number((startZoom + (1.0 - startZoom) * ease).toFixed(3));

      latestPadRef.current = { pan: nextPan, tilt: nextTilt };
      applyPadDomVisual(nextPan, nextTilt);
      liveChange({
        moverPanOffset: nextPan,
        moverTiltOffset: nextTilt,
        patternRotate: nextRotate,
        beamSpread: nextSpread,
        beamZoom: nextZoom,
      });
      homeRampRafRef.current = requestAnimationFrame(step);
    };

    homeRampRafRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    return () => {
      if (buildupRafRef.current !== null) cancelAnimationFrame(buildupRafRef.current);
      if (homeRampRafRef.current !== null) cancelAnimationFrame(homeRampRafRef.current);
      if (dropTimerRef.current !== null) window.clearTimeout(dropTimerRef.current);
      if (fwTimerRef.current !== null) window.clearTimeout(fwTimerRef.current);
      clearTiltSyncTimer();
    };
  }, []);

  const handleLaunchFireworks = () => {
    if (fwTimerRef.current !== null) {
      window.clearTimeout(fwTimerRef.current);
    }
    setFwFlashActive(true);
    const cur = consoleStateLatestRef.current;
    onChangeConsole({
      fireworksSeq: (cur.fireworksSeq ?? 0) + 1,
    });
    fwTimerRef.current = window.setTimeout(() => {
      fwTimerRef.current = null;
      setFwFlashActive(false);
    }, 650);
  };

  const handleHeavyDrop = () => {
    stopBuildupRamp(false);
    clearDropTimer();
    setDropFlashActive(true);
    const cur = consoleStateLatestRef.current;
    onChangeConsole({
      laserPattern: 'x_beams',
      laserOverdriveHold: true,
      cryoBurst: true,
      flamesBurst: true,
      fakeoutHold: false,
      beamSpread: 0.62,
      beamZoom: 1.15,
      masterDimmer: Math.max(cur.masterDimmer, 0.95),
      heavyDropSeq: (cur.heavyDropSeq ?? 0) + 1,
      fireworksSeq: (cur.fireworksSeq ?? 0) + 1,
    });
    dropTimerRef.current = window.setTimeout(() => {
      dropTimerRef.current = null;
      setDropFlashActive(false);
      onChangeConsole({
        laserOverdriveHold: false,
        cryoBurst: false,
        flamesBurst: false,
      });
    }, 1650);
  };

  const handleSelectRemoteCamAngle = (preset: CameraPresetId) => {
    if (onSelectCameraPreset) {
      onSelectCameraPreset(preset);
    } else {
      onChangeConsole({
        cinemaOrbit: false,
        activeCamPreset: preset,
        camPresetSeq: (consoleState.camPresetSeq ?? 0) + 1,
      });
    }
  };

  const updateSpreadFader = (next: number, commit: boolean) => {
    const patch: Partial<ConsoleState> = {
      beamSpread: next,
      beamZoom: Number((0.35 + next * 1.3).toFixed(3)),
    };
    if (commit) onChangeConsole(patch);
    else liveChange(patch);
  };

  const showExitLiveBtn = !isControllerLinked && Boolean(onChangeMode);
  const showRotateHint = fullscreenActive && isPortrait && !rotateHintDismissed;
  const fsLabel = formatFullscreenLabel(fullscreenActive, isAr);

  return (
    <section
      ref={sectionRef}
      aria-label="Pro Hardware Lighting & Laser Console"
      className="h-dvh w-screen bg-[#edf1f7] text-slate-900 flex flex-col overflow-hidden select-none p-1.5 sm:p-2 landscape:p-1.5 gap-1.5 sm:gap-2 landscape:gap-1.5"
      style={{
        paddingTop: 'max(6px, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(6px, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
      }}
    >
      <input
        ref={musicInputRef}
        type="file"
        accept=".mp3,.wav,.m4a,.aac,.ogg,audio/mpeg,audio/wav,audio/*"
        onChange={handleMusicFileChange}
        className="hidden"
        aria-label="Upload MP3 or WAV Music File"
      />
      <input
        ref={ledMediaInputRef}
        type="file"
        accept={LED_MEDIA_FILE_ACCEPT}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadLedMedia(file);
          e.target.value = '';
        }}
        className="hidden"
        aria-label="Upload LED Video Wall File"
      />

      {/* TOP FLOATING BUILDING-STYLE TOOLBAR CARD (No <header> tag to avoid dark-theme overrides) */}
      <div
        role="toolbar"
        aria-label="Live Control Toolbar"
        className="shrink-0 bg-white/95 border border-slate-200 rounded-xl shadow-[0_8px_24px_rgba(15,23,42,0.08)] px-1.5 py-1 xl:px-2 xl:py-1.5 overflow-x-auto no-scrollbar"
      >
        <div className="w-full lg:w-max lg:min-w-full landscape:w-max landscape:min-w-full flex flex-wrap lg:flex-nowrap landscape:flex-nowrap items-center justify-between gap-1 xl:gap-1.5">
          {/* Group A: Home + Audio Track Deck + Output + Crowd SFX */}
          <div className="w-full lg:w-auto landscape:w-auto flex items-center gap-1 min-w-0 shrink-0">
            {onOpenHome && !isControllerLinked && (
              <button
                type="button"
                onClick={onOpenHome}
                aria-label={t.homeBtn}
                title={t.homeBtn}
                className="h-7 px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-display font-bold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <Home className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                <span className="hidden sm:inline landscape:hidden xl:inline">{t.homeBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => musicInputRef.current?.click()}
              title={hasAudioTrack ? `Loaded: ${audioStatus.trackName}` : 'Upload MP3 / WAV'}
              className="h-7 px-2 rounded-lg bg-slate-50 hover:bg-fuchsia-50 border border-slate-200 hover:border-fuchsia-200 text-[10px] font-semibold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <Upload className="w-3 h-3 text-fuchsia-600 shrink-0" />
              <span>MP3</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!hasAudioTrack) {
                  musicInputRef.current?.click();
                } else {
                  onToggleAudioPlayPause();
                }
              }}
              aria-label={audioStatus.isPlaying ? 'Pause Track' : 'Play Track'}
              className={`h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer shrink-0 transition-colors ${
                audioStatus.isPlaying
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
              }`}
            >
              {audioStatus.isPlaying ? (
                <Pause className="w-3 h-3 fill-current" />
              ) : (
                <Play className="w-3 h-3 fill-current" />
              )}
            </button>

            <div className="hidden xl:flex items-center gap-1.5 px-2 h-7 rounded-lg bg-slate-50 border border-slate-200 max-w-[132px] shrink-0">
              <Music className="w-3 h-3 text-fuchsia-600 shrink-0" />
              <span className="text-[10.5px] font-medium text-slate-700 truncate">
                {hasAudioTrack ? audioStatus.trackName : 'No Track'}
              </span>
            </div>

            <div className="flex items-center gap-1 min-w-0 flex-1 sm:flex-none">
              <span className="font-mono-tabular text-[8.5px] xl:text-[9px] text-slate-500 w-6 xl:w-7 text-right shrink-0">
                {formatTime(displayTime)}
              </span>
              <input
                type="range"
                aria-label="Track Seek Bar"
                min={0}
                max={maxDuration}
                step={0.1}
                disabled={!hasAudioTrack || playbackDuration <= 0}
                value={Math.min(displayTime, maxDuration)}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setScrubbingTime(val);
                  onSeekAudio(val);
                }}
                onPointerUp={() => setScrubbingTime(null)}
                onBlur={() => setScrubbingTime(null)}
                className="w-10 sm:w-12 xl:w-28 accent-sky-600 h-1.5 bg-slate-200 rounded-lg cursor-pointer disabled:opacity-40"
              />
            </div>

            {/* Audio Output Switch (iPhone / Both) */}
            <div
              role="group"
              aria-label="Audio Output"
              className="h-7 p-0.5 rounded-lg bg-slate-100 border border-slate-200 flex items-center shrink-0"
            >
              <button
                type="button"
                onClick={() => onChangeSoundOutput('display')}
                aria-pressed={soundOutput === 'display'}
                title="Output audio to iPhone Stage Display"
                className={`h-full px-1 xl:px-1.5 rounded-md text-[9.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  soundOutput === 'display'
                    ? 'bg-white text-sky-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Smartphone className="w-3 h-3" />
                <span className="hidden sm:inline landscape:hidden xl:inline">iPhone</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeSoundOutput('both')}
                aria-pressed={soundOutput === 'both'}
                title="Output audio on Both Controller and iPhone"
                className={`h-full px-1 xl:px-1.5 rounded-md text-[9.5px] font-semibold flex items-center gap-1 cursor-pointer transition-colors ${
                  soundOutput === 'both'
                    ? 'bg-white text-amber-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Speaker className="w-3 h-3" />
                <span className="hidden sm:inline landscape:hidden xl:inline">Both</span>
              </button>
            </div>

            {onToggleCrowdSfx && onChangeCrowdSfxVolume && (
              <div className="h-7 px-1 xl:px-1.5 rounded-lg bg-slate-50 border border-slate-200 flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onToggleCrowdSfx}
                  aria-pressed={crowdSfxEnabled}
                  aria-label="Crowd SFX Mute Toggle"
                  title={crowdSfxEnabled ? 'Mute Crowd SFX' : 'Unmute Crowd SFX'}
                  className={`h-5 px-1 xl:px-1.5 rounded-md text-[9.5px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                    crowdSfxEnabled
                      ? 'bg-sky-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600'
                  }`}
                >
                  {crowdSfxEnabled ? (
                    <Volume2 className="w-3 h-3 shrink-0" />
                  ) : (
                    <VolumeX className="w-3 h-3 shrink-0" />
                  )}
                  <span className="hidden xl:inline">SFX</span>
                </button>
                <input
                  type="range"
                  aria-label="Crowd SFX Volume"
                  min={0}
                  max={1}
                  step={0.05}
                  value={crowdSfxEnabled ? crowdSfxVolume : 0}
                  onChange={(e) => onChangeCrowdSfxVolume(Number(e.target.value))}
                  className="w-8 sm:w-9 landscape:hidden xl:block xl:w-14 h-1.5 accent-sky-600 bg-slate-200 rounded-lg cursor-pointer"
                />
              </div>
            )}
          </div>

          {/* Group B: TAP BPM + Auto-DJ + Power + Files + Link + Fullscreen + Exit */}
          <div className="w-full lg:w-auto landscape:w-auto flex flex-wrap lg:flex-nowrap landscape:flex-nowrap items-center justify-between lg:justify-end landscape:justify-end gap-1 shrink-0">
            <button
              type="button"
              onClick={handleTapTempo}
              aria-label="Tap Tempo BPM"
              title="Tap repeatedly to lock show BPM (60–200 BPM)"
              className={`h-7 px-2 rounded-lg border text-[10px] font-mono-tabular font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                tapFlash
                  ? 'bg-amber-500 border-amber-500 text-white'
                  : 'bg-slate-50 hover:bg-amber-50 border-slate-200 hover:border-amber-300 text-slate-800'
              }`}
            >
              <span className={tapFlash ? 'text-white' : 'text-amber-600'}>TAP</span>
              <span>
                {Math.round(
                  (consoleState.autoDjDetectedBpm ?? 0) > 0
                    ? consoleState.autoDjDetectedBpm!
                    : consoleState.tiltBeatBpm || 128
                )}
              </span>
            </button>

            {/* AUTO-DJ / MIC SYNC + Sensitivity + Auto-Drop */}
            <div className="flex items-center gap-1 h-7 px-1 rounded-lg bg-slate-100/90 border border-slate-200 shrink-0">
              <button
                type="button"
                onClick={onToggleAutoDj}
                aria-pressed={Boolean(consoleState.autoDjEnabled)}
                aria-label="AUTO-DJ / MIC SYNC"
                title="Auto-DJ Mic / Line-In Beat & Drop Sync (syncs moving heads, LEDs, lasers & auto drops to live music)"
                className={`h-[22px] px-2 rounded-md border text-[9.5px] font-display font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                  consoleState.autoDjEnabled
                    ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                    : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-800'
                }`}
              >
                <Mic className={`w-3 h-3 shrink-0 ${consoleState.autoDjEnabled ? 'text-white' : 'text-sky-600'}`} />
                <span className="hidden sm:inline">{t.autoDjShort}</span>
                {consoleState.autoDjEnabled && (
                  <span className="font-mono-tabular text-[8.5px] text-white/95 font-bold">
                    {(consoleState.autoDjDetectedBpm ?? 0) > 0
                      ? `${Math.round(consoleState.autoDjDetectedBpm!)} BPM`
                      : 'ON'}
                  </span>
                )}
              </button>

              {consoleState.autoDjEnabled && (
                <button
                  type="button"
                  onClick={() =>
                    onChangeConsole({
                      autoDjDropMacrosEnabled: consoleState.autoDjDropMacrosEnabled === false,
                    })
                  }
                  aria-pressed={consoleState.autoDjDropMacrosEnabled !== false}
                  aria-label={t.autoDropBtn}
                  title="Automatically trigger Heavy Drop, Strobe & Flame Jets on detected bass drops after buildups"
                  className={`h-[22px] px-1.5 rounded-md border text-[9px] font-display font-bold cursor-pointer whitespace-nowrap transition-colors ${
                    consoleState.autoDjDropMacrosEnabled !== false
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-white border-slate-200 text-slate-500'
                  }`}
                >
                  {t.autoDropBtn}
                </button>
              )}

              <div
                className="flex items-center gap-1 px-0.5"
                title="Mic / Line-In Beat Detection Sensitivity (lower for loud clubs, higher for bedroom speakers)"
              >
                <span className="text-[8.5px] font-semibold text-slate-500 hidden 2xl:inline">
                  {t.sensLabel}
                </span>
                <input
                  type="range"
                  aria-label="Auto-DJ Mic Sensitivity"
                  min={0.1}
                  max={1.0}
                  step={0.05}
                  value={consoleState.autoDjSensitivity ?? consoleState.beatSensitivity ?? 0.65}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    onChangeConsole({
                      autoDjSensitivity: next,
                      beatSensitivity: next,
                    });
                  }}
                  className="w-8 sm:w-10 h-1.5 accent-emerald-600 cursor-pointer"
                />
                <span className="font-mono-tabular text-[8.5px] font-semibold text-slate-700 w-7 text-right hidden 2xl:inline">
                  {Math.round((consoleState.autoDjSensitivity ?? consoleState.beatSensitivity ?? 0.65) * 100)}%
                </span>
              </div>

              {onToggleSystemAudio && (
                <button
                  type="button"
                  data-testid="system-audio-btn"
                  onClick={onToggleSystemAudio}
                  title="Capture System / Tab Audio (line-in alternative to microphone)"
                  aria-label="Capture System Audio"
                  className="h-[22px] px-1.5 rounded-md border bg-white hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-sky-700 text-[9px] font-display font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <MonitorSpeaker className="w-3 h-3 shrink-0" />
                  <span className="hidden lg:inline">Sys</span>
                </button>
              )}

              {audioMetricsRef && (
                <LiveAudioMeters
                  metricsRef={audioMetricsRef}
                  active={Boolean(consoleState.autoDjEnabled || audioStatus.isPlaying)}
                  bpm={consoleState.autoDjDetectedBpm ?? 0}
                  compact
                />
              )}
            </div>

            <button
              type="button"
              onClick={onTogglePower}
              className={`h-7 px-1.5 xl:px-2.5 rounded-lg text-[9.5px] xl:text-[10px] font-display font-bold border flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                consoleState.masterPower
                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                  : 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
              }`}
            >
              {consoleState.masterPower ? (
                <Zap className="w-3 h-3 fill-current shrink-0" />
              ) : (
                <Power className="w-3 h-3 shrink-0" />
              )}
              <span>{consoleState.masterPower ? t.powerOn : t.blackout}</span>
            </button>

            <div className="flex items-center gap-1 shrink-0">
              {onToggleMobilePreview && (
                <button
                  type="button"
                  onClick={onToggleMobilePreview}
                  aria-expanded={mobilePreviewOpen}
                  aria-label={t.previewTitle}
                  title={t.previewTitle}
                  className={`md:hidden h-7 px-2 rounded-lg border text-[10px] font-display font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                    mobilePreviewOpen
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>3D</span>
                  {mobilePreviewOpen ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={onOpenSaveProject}
                title={t.saveProject}
                aria-label={t.saveProject}
                className="h-7 px-1.5 xl:px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
              >
                <Save className="w-3 h-3 text-emerald-600 shrink-0" />
                <span className="hidden xl:inline">{t.saveProject}</span>
              </button>

              <button
                type="button"
                onClick={onOpenLoadProject}
                title={t.loadProject}
                aria-label={t.loadProject}
                className="h-7 px-1.5 xl:px-2 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-[10px] font-semibold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
              >
                <FolderOpen className="w-3 h-3 text-amber-600 shrink-0" />
                <span className="hidden xl:inline">{t.loadProject}</span>
              </button>

              {onOpenStageSets && (
                <button
                  type="button"
                  onClick={onOpenStageSets}
                  title={t.setsBtn}
                  aria-label={t.setsBtn}
                  className="h-7 px-1.5 xl:px-2 rounded-lg bg-slate-50 hover:bg-sky-50 border border-slate-200 hover:border-sky-200 text-[10px] font-semibold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Landmark className="w-3 h-3 text-sky-600 shrink-0" />
                  <span className="hidden xl:inline">{t.setsBtn}</span>
                </button>
              )}

              {isControllerLinked ? (
                <div className="flex items-center gap-1">
                  {onChangeMode && (
                    <button
                      type="button"
                      onClick={() => onChangeMode('builder')}
                      title="Build & RFX on Controller (streams live to Stage Display)"
                      aria-label="Switch to Builder Mode"
                      className="h-7 px-2 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-[10px] font-display font-bold text-sky-800 cursor-pointer whitespace-nowrap"
                    >
                      Build
                    </button>
                  )}
                  <span
                    aria-label={`Room Code ${dualRoomCode}`}
                    className="h-7 px-2 rounded-lg bg-emerald-50 border border-emerald-200 text-[10px] font-mono-tabular font-bold text-emerald-800 flex items-center gap-1 whitespace-nowrap"
                  >
                    <Wifi className="w-3 h-3 shrink-0" />
                    <span>{dualRoomCode}</span>
                  </span>
                  <button
                    type="button"
                    onClick={onResyncStage}
                    title="Resync Stage"
                    aria-label="Resync Stage"
                    className="h-7 w-7 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-sky-600 cursor-pointer flex items-center justify-center"
                  >
                    <RefreshCw className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={onDisconnectDual}
                    title="Disconnect Dual-Screen"
                    aria-label="Disconnect Dual-Screen"
                    className="h-7 w-7 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 cursor-pointer flex items-center justify-center"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onOpenDualScreen}
                  title={t.dualTitle}
                  className={`h-7 px-2 rounded-lg border text-[10px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                    dualRole !== 'none' && dualStatus === 'connected'
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                      : 'bg-slate-50 hover:bg-sky-50 border-slate-200 text-slate-800'
                  }`}
                >
                  <Wifi className="w-3 h-3 text-sky-600 shrink-0" />
                  <span className="font-mono-tabular landscape:hidden xl:inline">
                    {dualRoomCode ? dualRoomCode : t.syncBtn}
                  </span>
                </button>
              )}

              {onOpenTimeline && (
                <button
                  type="button"
                  data-testid="live-header-timeline-btn"
                  onClick={onOpenTimeline}
                  aria-label="Open Timecode Timeline"
                  title="Open Timecode Show Timeline"
                  className="h-7 px-2 rounded-lg border border-cyan-500/50 bg-[#11151d] hover:bg-[#19202d] text-cyan-300 hover:text-cyan-200 text-[9.5px] xl:text-[10px] font-display font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors shadow-xs"
                >
                  <Clock className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">TC</span>
                </button>
              )}

              <button
                type="button"
                data-testid="live-fullscreen-btn"
                onClick={handleToggleFullscreen}
                aria-pressed={fullscreenActive}
                aria-label={fsLabel}
                title={fsLabel}
                className={`h-7 px-1.5 xl:px-2 rounded-lg border text-[9.5px] xl:text-[10px] font-display font-bold flex items-center justify-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                  fullscreenActive
                    ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-800'
                }`}
              >
                {fullscreenActive ? (
                  <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 shrink-0 text-sky-600" />
                )}
                <span className="hidden xl:inline">
                  {fullscreenActive ? (isAr ? 'خروج' : 'Exit FS') : isAr ? 'بالعرض' : 'Full'}
                </span>
              </button>

              {showExitLiveBtn && (
                <button
                  type="button"
                  data-testid="exit-live-mode-btn"
                  onClick={() => onChangeMode?.('builder')}
                  aria-label="Exit Live Mode"
                  title="Exit Live Mode and return to Builder"
                  className="h-7 px-1.5 xl:px-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 hover:border-sky-400 text-[9.5px] xl:text-[10px] font-display font-bold text-slate-800 flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.05)]"
                >
                  <LogOut className="w-3 h-3 text-sky-600 shrink-0" />
                  <span className="hidden xl:inline">{t.exitLiveMode}</span>
                  <span className="xl:hidden">{isAr ? 'بناء' : 'Build'}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* PORTRAIT-IN-FULLSCREEN ROTATION HINT (shown only when fullscreen entered while upright on phone) */}
      {showRotateHint && (
        <div
          role="status"
          className="shrink-0 bg-sky-50 border border-sky-200 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] text-sky-900 shadow-xs"
        >
          <span className="flex items-center gap-2 min-w-0 font-medium">
            <RotateCw className="w-3.5 h-3.5 text-sky-600 shrink-0" />
            <span className="truncate">
              {isAr
                ? 'دوّر الهاتف بالعرض للاستفادة من وضع ملء الشاشة الكامل.'
                : 'Rotate your phone sideways for the full landscape deck layout.'}
            </span>
          </span>
          <button
            type="button"
            onClick={() => setRotateHintDismissed(true)}
            aria-label={t.close}
            className="p-1 rounded-md hover:bg-sky-100 text-sky-700 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* MOBILE COLLAPSIBLE FLOATING 3D STAGE PREVIEW CARD */}
      {onToggleMobilePreview && (
        <div
          aria-label="3D Stage Preview"
          className="md:hidden shrink-0 rounded-xl border border-slate-200 bg-white shadow-[0_8px_24px_rgba(15,23,42,0.1)] overflow-hidden z-20"
        >
          <div className="h-7 px-2.5 bg-slate-50/90 border-b border-slate-100 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-[10px] font-display font-bold text-slate-800">
              <span className="truncate">{t.previewTitle}</span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <span className={consoleState.masterPower ? 'text-emerald-700 font-semibold' : 'text-rose-600 font-semibold'}>
                {consoleState.masterPower ? t.powerOn : t.blackout}
              </span>
              {consoleState.autoDjEnabled && (
                <>
                  <span className="text-slate-300" aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-[9.5px] text-emerald-700 font-semibold">
                    {(consoleState.autoDjDetectedBpm ?? 0) > 0
                      ? `${Math.round(consoleState.autoDjDetectedBpm!)} BPM`
                      : 'Auto-DJ'}
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onToggleMobilePreview}
              aria-label={mobilePreviewOpen ? t.previewHide : t.previewShow}
              className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-white hover:bg-slate-100 border border-slate-200 text-[9.5px] font-semibold text-slate-700 cursor-pointer shrink-0"
            >
              <span>{mobilePreviewOpen ? t.previewHide : t.previewShow}</span>
              {mobilePreviewOpen ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
          {mobilePreviewOpen && (
            <div className="relative w-full h-[138px] landscape:h-[104px] bg-black overflow-hidden">
              {mobilePreviewNode}
            </div>
          )}
        </div>
      )}

      {/* UNIFIED FLOATING CAM ANGLES + BASS + SCENE CUES + PRO TOOLS CARD */}
      <div className="shrink-0 bg-white/95 border border-slate-200 rounded-xl shadow-[0_6px_18px_rgba(15,23,42,0.06)] px-1.5 xl:px-2 py-1 flex flex-col lg:flex-row landscape:flex-row lg:items-center landscape:items-center gap-1 xl:gap-2 overflow-x-auto no-scrollbar">
        {/* Remote Camera Angles & Bass Shake */}
        <div
          aria-label="Remote Camera Angles & Bass Shake"
          className="flex items-center justify-between lg:justify-start landscape:justify-start gap-1 shrink-0"
        >
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-display text-[9.5px] font-bold text-slate-500 flex items-center gap-1 mr-0.5 whitespace-nowrap">
              <Camera className="w-3 h-3 text-sky-600 shrink-0" />
              <span className="hidden xl:inline">Camera</span>
            </span>

            {(
              [
                { id: 'front', label: 'FOH Wide', shortLabel: 'FOH' },
                { id: 'dj', label: 'DJ POV', shortLabel: 'DJ' },
                { id: 'rail', label: 'Rail POV', shortLabel: 'Rail' },
              ] as Array<{ id: CameraPresetId; label: string; shortLabel: string }>
            ).map((cam) => {
              const active = !consoleState.cinemaOrbit && currentCamPreset === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => handleSelectRemoteCamAngle(cam.id)}
                  className={`h-6 px-1.5 xl:px-2 rounded-lg border text-[9px] xl:text-[9.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                    active
                      ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                  }`}
                >
                  <span className="xl:hidden">{cam.shortLabel}</span>
                  <span className="hidden xl:inline">{cam.label}</span>
                </button>
              );
            })}

            {onOpenCamPathSetup && (
              <button
                type="button"
                onClick={onOpenCamPathSetup}
                title="Configure custom multi-step Cinema Camera flight path"
                className="h-6 px-1.5 xl:px-2 rounded-lg border text-[9px] xl:text-[9.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors bg-slate-50 border-slate-200 text-sky-700 hover:bg-sky-50"
              >
                Path
              </button>
            )}

            <button
              type="button"
              onClick={() => onChangeConsole({ cinemaOrbit: !consoleState.cinemaOrbit })}
              aria-pressed={consoleState.cinemaOrbit}
              className={`h-6 px-1.5 xl:px-2 rounded-lg border text-[9px] xl:text-[9.5px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                consoleState.cinemaOrbit
                  ? 'bg-fuchsia-600 border-fuchsia-600 text-white shadow-xs'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
              }`}
            >
              <span className="xl:hidden">Orbit</span>
              <span className="hidden xl:inline">{t.camCinemaOrbit}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onChangeConsole({ bassShakeEnabled: !consoleState.bassShakeEnabled })
            }
            aria-pressed={consoleState.bassShakeEnabled}
            title={t.bassShakeBtn}
            className={`h-6 px-1.5 xl:px-2 rounded-lg border text-[9px] xl:text-[9.5px] font-semibold flex items-center gap-0.5 xl:gap-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              consoleState.bassShakeEnabled
                ? 'bg-amber-500 border-amber-500 text-white shadow-xs'
                : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Volume2 className="w-3 h-3 shrink-0" />
            <span>Bass</span>
          </button>
        </div>

        <div className="hidden lg:block landscape:block w-px h-5 bg-slate-200 shrink-0" aria-hidden="true" />
        <div className="lg:hidden landscape:hidden h-px bg-slate-100 shrink-0" aria-hidden="true" />

        {/* Scene Cues Quick Trigger / Save + Pro Tools */}
        <div
          aria-label="Scene Cues"
          className="flex-1 min-w-0 flex items-center gap-1"
        >
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-display text-[9.5px] font-bold text-violet-700 flex items-center gap-1 whitespace-nowrap">
              <Sparkles className="w-3 h-3 text-violet-600 shrink-0" />
              <span className="hidden xl:inline">Cues</span>
            </span>
            {onOpenCueProgrammer && (
              <button
                type="button"
                data-testid="open-cue-programmer-btn"
                onClick={onOpenCueProgrammer}
                title="Open FOH Cue List & Show Programmer (unlimited cues, fade times, JSON export)"
                className="h-6 px-1.5 rounded-lg border bg-violet-50 border-violet-200 hover:bg-violet-100 text-violet-800 text-[9px] font-display font-bold flex items-center gap-0.5 cursor-pointer whitespace-nowrap transition-colors"
              >
                <ListMusic className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">List</span>
              </button>
            )}
            {onSaveCue && (
              <button
                type="button"
                onClick={() => setCueSaveArmed((v) => !v)}
                aria-pressed={cueSaveArmed}
                title="Tap Save, then tap Cue 1–8 to snapshot the current stage look"
                className={`h-6 px-1.5 xl:px-2 rounded-lg border text-[9px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  cueSaveArmed
                    ? 'bg-violet-600 border-violet-600 text-white shadow-xs'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {cueSaveArmed ? 'Tap Cue…' : 'Save'}
              </button>
            )}
            {onChangeCueFadeSec && (
              <button
                type="button"
                onClick={() => {
                  const idx = FADE_TIME_OPTIONS.indexOf(
                    cueFadeSec as (typeof FADE_TIME_OPTIONS)[number]
                  );
                  const next = FADE_TIME_OPTIONS[(idx + 1) % FADE_TIME_OPTIONS.length];
                  onChangeCueFadeSec(next);
                }}
                title="Cue Smooth Crossfade Time (tap to cycle 0s / 0.5s / 1.5s / 3s / 5s)"
                className={`h-6 px-1 xl:px-1.5 rounded-lg border font-mono-tabular text-[9px] font-bold cursor-pointer whitespace-nowrap transition-colors ${
                  cueFadeSec > 0
                    ? 'bg-sky-50 border-sky-200 text-sky-700'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cueFadeSec}s
              </button>
            )}
            {onGoPrevCue && (
              <button
                type="button"
                onClick={onGoPrevCue}
                aria-label="Previous Cue"
                title="Go to previous occupied Cue"
                className="h-6 w-6 rounded-lg border bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            )}
            {onGoNextCue && (
              <button
                type="button"
                onClick={onGoNextCue}
                aria-label="Go Next Cue"
                title="GO — Smooth transition to next occupied Cue"
                className="h-6 px-1.5 xl:px-2 rounded-lg border bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-500 text-[9px] xl:text-[9.5px] font-display font-bold flex items-center gap-0.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>GO</span>
                <ChevronRight className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex-1 min-w-[148px] grid grid-cols-8 gap-0.5 xl:gap-1">
            {consoleState.savedCues.slice(0, 8).map((cue) => {
              const isActive = consoleState.activeCueId === cue.id && cue.occupied;
              const swatch = cue.laserColorPalette
                ? LASER_COLOR_BANKS[cue.laserColorPalette]?.primary ?? '#22d3ee'
                : cue.colorPalette === 'custom'
                ? cue.customColor
                : COLOR_PALETTES[cue.colorPalette]?.primary ?? '#22d3ee';
              return (
                <button
                  key={cue.id}
                  type="button"
                  onClick={() => {
                    if (cueSaveArmed && onSaveCue) {
                      onSaveCue(cue.id, cue.occupied ? cue.name : `Cue ${cue.id}`);
                      setCueSaveArmed(false);
                    } else if (cue.occupied && onLoadCue) {
                      onLoadCue(cue);
                    }
                  }}
                  disabled={!cueSaveArmed && !cue.occupied}
                  title={
                    cueSaveArmed
                      ? `Save current look into Cue ${cue.id}`
                      : cue.occupied
                      ? `Trigger ${cue.name}`
                      : `Cue ${cue.id} (Empty)`
                  }
                  className={`h-6 px-0.5 xl:px-1 rounded-lg border text-[8.5px] xl:text-[9px] font-semibold flex items-center justify-center gap-0.5 xl:gap-1 truncate transition-colors ${
                    cueSaveArmed
                      ? 'bg-violet-50 border-violet-300 text-violet-900 cursor-pointer hover:bg-violet-100'
                      : isActive
                      ? 'bg-violet-600 border-violet-600 text-white shadow-xs cursor-pointer'
                      : cue.occupied
                      ? 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100 cursor-pointer'
                      : 'bg-slate-50/50 border-slate-200/70 text-slate-400 cursor-default'
                  }`}
                >
                  <span
                    className="hidden xl:block w-1.5 h-1.5 rounded-full shrink-0"
                    style={{
                      background: cue.occupied ? swatch : '#cbd5e1',
                    }}
                  />
                  <span className="truncate">
                    {cue.occupied ? cue.name : cue.id}
                  </span>
                </button>
              );
            })}
          </div>

          {(onOpenTimeline || onOpenMidi || onOpenRecorder || onEnterClientPreview) && (
            <div className="flex items-center gap-1 shrink-0 pl-1 xl:pl-1.5 border-l border-slate-200">
              {onOpenTimeline && (
                <button
                  type="button"
                  onClick={onOpenTimeline}
                  title="Open Timecode Show Timeline"
                  className="h-6 px-1.5 xl:px-2 rounded-lg border bg-slate-50 border-slate-200 hover:border-sky-300 hover:bg-sky-50 text-sky-700 text-[9px] font-display font-bold flex items-center gap-0.5 xl:gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Clock className="w-3 h-3 shrink-0" />
                  <span>TC</span>
                </button>
              )}
              {onOpenMidi && (
                <button
                  type="button"
                  onClick={onOpenMidi}
                  title="Open USB MIDI Controller Mapper & DMX Bridge"
                  className="h-6 px-1.5 xl:px-2 rounded-lg border bg-slate-50 border-slate-200 hover:border-violet-300 hover:bg-violet-50 text-violet-700 text-[9px] font-display font-bold flex items-center gap-0.5 xl:gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Usb className="w-3 h-3 shrink-0" />
                  <span>MIDI</span>
                </button>
              )}
              {onOpenRecorder && (
                <button
                  type="button"
                  onClick={onOpenRecorder}
                  title="Show Video Recorder & 4K PNG Snapshot"
                  className={`h-6 px-1.5 xl:px-2 rounded-lg border text-[9px] font-display font-bold flex items-center gap-0.5 xl:gap-1 cursor-pointer whitespace-nowrap transition-colors ${
                    isRecording
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-slate-50 border-slate-200 hover:border-rose-300 hover:bg-rose-50 text-rose-700'
                  }`}
                >
                  <Video className="w-3 h-3 shrink-0" />
                  <span>REC</span>
                </button>
              )}
              {onEnterClientPreview && (
                <button
                  type="button"
                  data-testid="enter-client-preview-btn"
                  onClick={onEnterClientPreview}
                  title="Enter Client Preview Mode (hide all controls & start cinematic tour)"
                  className="h-6 px-1.5 xl:px-2 rounded-lg border bg-cyan-50 border-cyan-300 hover:bg-cyan-100 text-cyan-800 text-[9px] font-display font-bold flex items-center gap-0.5 xl:gap-1 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Eye className="w-3 h-3 shrink-0" />
                  <span className="hidden sm:inline">Preview</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* BUILDING-STYLE 3-COLUMN FLOATING CONSOLE BODY (Landscape-First Full-Width Grid) */}
      <div className="flex-1 min-h-0 flex flex-col sm:grid sm:grid-cols-12 landscape:grid landscape:grid-cols-12 gap-1.5 sm:gap-2 overflow-y-auto sm:overflow-hidden landscape:overflow-hidden console-scroll">
        {/* TOP / LEFT PANEL: Laser Patterns, Fixtures/DMX & Independent Color Banks */}
        <div className="sm:col-span-5 landscape:col-span-5 shrink-0 sm:min-h-0 landscape:min-h-0 p-2 landscape:p-1.5 rounded-xl bg-white/95 border border-slate-200 shadow-[0_8px_24px_rgba(15,23,42,0.08)] flex flex-col gap-2.5 sm:gap-3 landscape:gap-1.5 overflow-y-auto console-scroll">
          {/* 1. Laser Patterns — Compact Essential Numbered Squares (P1..P8) */}
          <div className="flex flex-col gap-1.5 shrink-0">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <span className="font-display text-[10px] sm:text-[10.5px] font-bold text-slate-800 whitespace-nowrap leading-tight">
                {t.laserPatternsTitle}
              </span>
              {consoleState.laserPattern === 'logo_text' ? (
                <div className="flex items-center gap-1">
                  <Type className="w-3 h-3 text-amber-600 shrink-0" />
                  <input
                    type="text"
                    maxLength={18}
                    value={consoleState.logoLasText}
                    onChange={(e) => onChangeConsole({ logoLasText: e.target.value })}
                    placeholder="BEYOND3D"
                    aria-label="LogoLas Projected Text"
                    className="w-24 sm:w-28 h-5 px-1.5 rounded-md bg-slate-50 border border-amber-400 text-[10px] font-display font-bold text-slate-900 outline-none focus:border-amber-600"
                  />
                </div>
              ) : (
                <span
                  data-testid="live-active-pattern-readout"
                  className="font-mono-tabular text-[9px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-1.5 py-0.5 rounded whitespace-nowrap leading-none"
                >
                  {getLaserPatternCode(consoleState.laserPattern)} ·{' '}
                  {getLaserPatternLabel(consoleState.laserPattern, language)}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1 shrink-0">
              {ESSENTIAL_LASER_PATTERNS.map((pat) => {
                const active = consoleState.laserPattern === pat.id;
                const patName = language === 'ar' ? pat.labelAr : pat.label;
                return (
                  <button
                    key={pat.id}
                    type="button"
                    data-testid={`live-pattern-${pat.code.toLowerCase()}`}
                    aria-pressed={active}
                    aria-label={`${pat.code} ${patName}`}
                    title={`${pat.code} — ${patName}`}
                    onClick={() => onChangeConsole({ laserPattern: pat.id })}
                    className={`h-6.5 w-7.5 sm:h-7 sm:w-8 rounded-md border font-mono-tabular text-[9px] sm:text-[9.5px] font-extrabold leading-none flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                      active
                        ? 'bg-sky-600 border-sky-700 text-white shadow-xs ring-1 ring-sky-300'
                        : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-sky-50 hover:border-sky-300'
                    }`}
                  >
                    {pat.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Fixture Toggles (Lasers, Moving Heads, LED Wall) + DMX Channels (CH A-D) */}
          <div className="shrink-0 flex flex-col gap-1 pt-1.5 border-t border-slate-100">
            <span className="font-display text-[10px] font-bold text-slate-800 leading-tight">
              {t.fixturesChannelsTitle}
            </span>

            <div className="grid grid-cols-1 xl:grid-cols-[1.08fr_1fr] gap-1">
              <div className="grid grid-cols-3 gap-0.5 sm:gap-1">
                <button
                  type="button"
                  onClick={handleToggleAllLasers}
                  aria-pressed={anyLaserActive}
                  className={`min-h-[17px] sm:min-h-[19px] px-1 sm:px-1.5 py-0.5 rounded border text-[7.5px] sm:text-[8.5px] font-display font-bold tracking-wide uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                    anyLaserActive
                      ? 'bg-sky-600 border-sky-700 text-white'
                      : 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`w-[3px] h-2.5 rounded-full shrink-0 ${
                      anyLaserActive ? 'bg-white' : 'bg-slate-300'
                    }`}
                  />
                  <span className="truncate">Lasers</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeConsole({
                      activeGroups: {
                        ...consoleState.activeGroups,
                        movingHeads: !consoleState.activeGroups.movingHeads,
                      },
                    })
                  }
                  aria-pressed={consoleState.activeGroups.movingHeads}
                  className={`min-h-[17px] sm:min-h-[19px] px-1 sm:px-1.5 py-0.5 rounded border text-[7.5px] sm:text-[8.5px] font-display font-bold tracking-wide uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                    consoleState.activeGroups.movingHeads
                      ? 'bg-amber-500 border-amber-600 text-white'
                      : 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`w-[3px] h-2.5 rounded-full shrink-0 ${
                      consoleState.activeGroups.movingHeads ? 'bg-white' : 'bg-slate-300'
                    }`}
                  />
                  <span className="truncate">Moving Heads</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onChangeConsole({
                      activeGroups: {
                        ...consoleState.activeGroups,
                        ledWall: !consoleState.activeGroups.ledWall,
                      },
                    })
                  }
                  aria-pressed={consoleState.activeGroups.ledWall}
                  className={`min-h-[17px] sm:min-h-[19px] px-1 sm:px-1.5 py-0.5 rounded border text-[7.5px] sm:text-[8.5px] font-display font-bold tracking-wide uppercase flex items-center gap-1 cursor-pointer transition-colors ${
                    consoleState.activeGroups.ledWall
                      ? 'bg-emerald-600 border-emerald-700 text-white'
                      : 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <span
                    className={`w-[3px] h-2.5 rounded-full shrink-0 ${
                      consoleState.activeGroups.ledWall ? 'bg-white' : 'bg-slate-300'
                    }`}
                  />
                  <span className="truncate">LED Wall</span>
                </button>
              </div>

              <div className="flex flex-wrap xl:flex-nowrap items-center gap-0.5 sm:gap-1 min-w-0">
                {dmxGroupDefs.map((ch) => {
                  const isOn = consoleState.dmxGroups ? consoleState.dmxGroups[ch.id] !== false : true;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      aria-pressed={isOn}
                      title={`${ch.label} (${ch.id})`}
                      style={
                        isOn
                          ? { backgroundColor: ch.color, borderColor: ch.color }
                          : undefined
                      }
                      onClick={() =>
                        onChangeConsole({
                          dmxGroups: {
                            ...ensureDmxGroupsActiveMap(dmxGroupDefs, consoleState.dmxGroups),
                            [ch.id]: !isOn,
                          },
                        })
                      }
                      className={`min-h-[18px] sm:min-h-[20px] flex-1 min-w-[38px] px-1 py-0.5 rounded border text-[7.5px] sm:text-[8px] font-display font-bold tracking-tight flex items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                        isOn
                          ? 'text-white shadow-xs'
                          : 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: isOn ? '#ffffff' : ch.color }}
                      />
                      <span className="truncate">{ch.label}</span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  data-testid="console-manage-dmx-groups-btn"
                  onClick={() => setDmxManagerOpen(true)}
                  title="Manage DMX Groups"
                  aria-label="Manage DMX Groups"
                  className="min-h-[18px] sm:min-h-[20px] w-6 shrink-0 rounded border bg-slate-100 hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-600 hover:text-sky-700 flex items-center justify-center cursor-pointer"
                >
                  <Settings className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>

          {/* 3. Three Independent Color Banks */}
          <div className="shrink-0 flex flex-col gap-1 pt-1.5 border-t border-slate-100">
            {/* Bank A: Laser Color */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="font-display text-[9.5px] font-bold text-slate-800 leading-tight">
                  {t.laserColorTitle}
                </span>
                <span className="text-[8.5px] text-slate-400 leading-none">
                  Projectors
                </span>
              </div>
              <div className="grid grid-cols-5 gap-0.5">
                {LASER_COLOR_SWATCHES.map((id) => {
                  const bank = LASER_COLOR_BANKS[id];
                  const active = (consoleState.laserColorPalette ?? 'cyber_cyan') === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeConsole({ laserColorPalette: id })}
                      className={`min-h-[15px] sm:min-h-[17px] px-1 py-0.5 rounded border text-[7px] sm:text-[7.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-sky-50 border-sky-600 text-sky-950 ring-1 ring-sky-500/40'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs border border-slate-300 shrink-0"
                        style={{ background: bank.swatch }}
                      />
                      <span className="truncate">{bank.label}</span>
                    </button>
                  );
                })}

                {/* Dual-Split (Lasers) */}
                <button
                  type="button"
                  aria-pressed={consoleState.laserDualSplit ?? consoleState.dualColorSplit}
                  onClick={() =>
                    onChangeConsole({
                      laserDualSplit: !(consoleState.laserDualSplit ?? consoleState.dualColorSplit),
                    })
                  }
                  className={`min-h-[15px] sm:min-h-[17px] px-1 py-0.5 rounded border text-[7px] sm:text-[7.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                    (consoleState.laserDualSplit ?? consoleState.dualColorSplit)
                      ? 'bg-fuchsia-50 border-fuchsia-500 text-fuchsia-950 ring-1 ring-fuchsia-400/40'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs border border-slate-300 shrink-0"
                    style={{
                      background: 'linear-gradient(135deg, #00f0ff 50%, #ff1ead 50%)',
                    }}
                  />
                  <span className="truncate">Dual-Split</span>
                </button>

                {/* RGB Rainbow (Lasers) */}
                <button
                  type="button"
                  aria-pressed={(consoleState.laserColorPalette ?? 'cyber_cyan') === 'rainbow'}
                  onClick={() => onChangeConsole({ laserColorPalette: 'rainbow' })}
                  className={`col-span-2 min-h-[15px] sm:min-h-[17px] px-1 py-0.5 rounded border text-[7px] sm:text-[7.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                    (consoleState.laserColorPalette ?? 'cyber_cyan') === 'rainbow'
                      ? 'bg-sky-50 border-sky-600 text-sky-950 ring-1 ring-sky-500/40'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-xs border border-slate-300 shrink-0"
                    style={{ background: LASER_COLOR_BANKS.rainbow.swatch }}
                  />
                  <span className="truncate">RGB Rainbow</span>
                </button>
              </div>
            </div>

            {/* Bank B: Lights / Beam Color */}
            <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="font-display text-[9.5px] font-bold text-slate-800 leading-tight">
                  {t.lightsColorTitle}
                </span>
                <span className="text-[8.5px] text-slate-400 leading-none">
                  Movers · Wash · Blinders
                </span>
              </div>
              <div className="grid grid-cols-4 gap-0.5">
                {LIGHT_COLOR_SWATCHES.map((id) => {
                  const bank = LIGHT_COLOR_BANKS[id];
                  const active = (consoleState.lightColorPalette ?? 'pure_white') === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeConsole({ lightColorPalette: id })}
                      className={`min-h-[15px] sm:min-h-[17px] px-1 py-0.5 rounded border text-[6.5px] min-[390px]:text-[7px] sm:text-[7.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-amber-50 border-amber-500 text-amber-950 ring-1 ring-amber-400/40'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs border border-slate-300 shrink-0"
                        style={{ background: bank.swatch }}
                      />
                      <span className="truncate">{bank.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bank C: LED Wall Color / Theme + Upload Video + Live VJ Stream */}
            <div className="flex flex-col gap-1 pt-1.5 border-t border-slate-100">
              <div className="flex items-center justify-between">
                <span className="font-display text-[9.5px] font-bold text-slate-800 leading-tight">
                  {t.ledColorTitle}
                </span>
                <span className="text-[8.5px] text-slate-400 leading-none">
                  LED screen
                </span>
              </div>
              <div className="grid grid-cols-4 gap-0.5">
                {LED_COLOR_SWATCHES.map((id) => {
                  const bank = LED_COLOR_BANKS[id];
                  const active = (consoleState.ledColorPalette ?? 'original') === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => onChangeConsole({ ledColorPalette: id })}
                      className={`min-h-[15px] sm:min-h-[17px] px-1 py-0.5 rounded border text-[6.5px] min-[390px]:text-[7px] sm:text-[7.5px] font-semibold flex items-center gap-1 cursor-pointer ${
                        active
                          ? 'bg-emerald-50 border-emerald-500 text-emerald-950 ring-1 ring-emerald-400/40'
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-xs border border-slate-300 shrink-0"
                        style={{ background: bank.swatch }}
                      />
                      <span className="truncate">{bank.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1 pt-0.5 min-w-0">
                <button
                  type="button"
                  onClick={() => ledMediaInputRef.current?.click()}
                  disabled={Boolean(ledMediaState.loading)}
                  title="Upload LED video or image (any file size)"
                  className="h-[21px] sm:h-6 px-1.5 sm:px-2 rounded bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white text-[8.5px] sm:text-[9px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-2.5 h-2.5 shrink-0" />
                  <span>{ledMediaState.loading ? 'Loading…' : t.uploadMp4Btn}</span>
                </button>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    onConnectVjStream(vjCodeInput);
                  }}
                  className="h-[21px] sm:h-6 flex items-center gap-1 bg-slate-100 border border-slate-300 rounded px-1.5 min-w-0 shrink-0"
                >
                  <span className="text-[8px] sm:text-[8.5px] font-semibold text-sky-800 whitespace-nowrap">
                    📡 Link VJ
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={vjCodeInput}
                    onChange={(e) =>
                      setVjCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="0000"
                    aria-label="Link VJ App 4-digit code"
                    className="w-9 sm:w-10 h-4 px-0.5 rounded bg-white border border-slate-300 font-mono-tabular text-[8.5px] sm:text-[9px] font-bold tracking-wider text-center text-slate-900 outline-none focus:border-sky-500"
                  />
                  {vjStreamStatus === 'streaming' ||
                  vjStreamStatus === 'waiting' ||
                  vjStreamStatus === 'connecting' ||
                  vjStreamStatus === 'connected' ? (
                    <button
                      type="button"
                      onClick={onDisconnectVjStream}
                      title="Disconnect Live VJ Stream"
                      className="h-4 px-1.5 rounded bg-rose-600 hover:bg-rose-500 text-white text-[8px] font-bold flex items-center gap-0.5 cursor-pointer"
                    >
                      <X className="w-2.5 h-2.5" />
                      <span>
                        {vjStreamStatus === 'streaming'
                          ? 'Live'
                          : vjStreamStatus === 'waiting'
                          ? 'Wait'
                          : '...'}
                      </span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={vjCodeInput.length !== 4}
                      title="Link External VJ App Stream"
                      className="h-4 px-1.5 rounded bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-[8px] font-bold flex items-center gap-0.5 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Radio className="w-2.5 h-2.5" />
                      <span>Link</span>
                    </button>
                  )}
                </form>

                {ledMediaState.kind !== 'none' && (
                  <div className="flex items-center gap-1 ml-auto shrink-0">
                    <button
                      type="button"
                      onClick={() => onChangeLedConfig({ useMedia: !ledConfig.useMedia })}
                      title={
                        ledMediaState.name
                          ? `${ledMediaState.name}${ledMediaState.sizeBytes ? ` (${formatMediaFileSize(ledMediaState.sizeBytes)})` : ''}`
                          : undefined
                      }
                      className={`h-[21px] sm:h-6 px-1.5 sm:px-2 rounded border text-[8.5px] sm:text-[9px] font-semibold flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 ${
                        ledConfig.useMedia
                          ? 'bg-emerald-600 border-emerald-700 text-white'
                          : 'bg-slate-100 border-slate-300 text-slate-700'
                      }`}
                    >
                      <Film className="w-2.5 h-2.5 shrink-0" />
                      <span>
                        {ledConfig.useMedia
                          ? ledMediaState.kind === 'stream'
                            ? 'Stream ON'
                            : ledMediaState.sizeBytes
                            ? `Video · ${formatMediaFileSize(ledMediaState.sizeBytes)}`
                            : 'Video ON'
                          : 'Shader'}
                      </span>
                    </button>
                    {onClearLedMedia && (
                      <button
                        type="button"
                        onClick={onClearLedMedia}
                        title="Clear uploaded LED media"
                        className="h-[21px] sm:h-6 w-5 rounded border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                )}
              </div>
              {ledMediaState.error && (
                <p className="text-[8px] text-rose-600 leading-tight truncate" title={ledMediaState.error}>
                  {ledMediaState.error}
                </p>
              )}
              {vjStreamStatus === 'error' && vjStreamError && (
                <p className="text-[8px] text-rose-600 leading-tight truncate">{vjStreamError}</p>
              )}
            </div>
          </div>
        </div>

        {/* MIDDLE PANEL: SHOW MACROS + INSTANT FX BANK (Hold-to-Fire Tactile Pads) */}
        <div className="sm:col-span-3 lg:col-span-2 landscape:col-span-3 shrink-0 sm:min-h-0 landscape:min-h-0 p-2 landscape:p-1.5 rounded-xl bg-white/95 border border-slate-200 shadow-[0_8px_24px_rgba(15,23,42,0.08)] flex flex-col gap-1.5 landscape:gap-1 overflow-y-auto console-scroll">
          {placedControlHubs.length > 0 && (
            <div className="shrink-0 flex flex-wrap items-center gap-1 pb-1.5 border-b border-slate-100">
              <span className="font-display text-[8.5px] font-bold text-slate-500 mr-0.5">
                Hubs
              </span>
              {placedControlHubs.map((hubId) => {
                const preset = CONTROL_HUB_PRESETS[hubId];
                const isActive = consoleState.activeControlMode === hubId;
                return (
                  <button
                    key={hubId}
                    type="button"
                    title={preset.title}
                    onClick={() => onChangeConsole(preset.patch)}
                    className={`px-2 py-0.5 rounded-lg text-[8.5px] font-bold border cursor-pointer transition-colors ${
                      isActive
                        ? 'bg-violet-600 border-violet-600 text-white shadow-xs'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                    }`}
                  >
                    {preset.shortName}
                  </button>
                );
              })}
            </div>
          )}

          {/* Pro Riddim / Dubstep Show Macros */}
          <div className="shrink-0 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-1">
              <span className="font-display text-[10px] sm:text-[10.5px] font-bold text-slate-800 leading-tight truncate">
                {t.showMacrosTitle}
              </span>
              <span className="font-mono-tabular text-[8.5px] text-slate-400 leading-none shrink-0">
                Drop FX
              </span>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-1 landscape:grid-cols-1 gap-1">
              {/* BUILD-UP (Hold or Toggle: 4s smooth ramp) */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  buildupDownTimeRef.current = performance.now();
                  buildupWasActiveAtDownRef.current = buildupActive;
                  if (!buildupActive) {
                    startBuildupRamp();
                  }
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  const heldMs = performance.now() - buildupDownTimeRef.current;
                  if (buildupWasActiveAtDownRef.current || heldMs >= 320) {
                    stopBuildupRamp(true);
                  }
                }}
                onPointerCancel={() => stopBuildupRamp(true)}
                className={`relative overflow-hidden min-h-[22px] sm:min-h-[24px] lg:min-h-[32px] px-1.5 py-0.5 rounded-lg border font-display text-[8px] sm:text-[9px] lg:text-[9.5px] font-bold tracking-wide flex items-center justify-center gap-1 touch-none cursor-pointer transition-colors ${
                  buildupActive
                    ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                    : 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                }`}
                title="Hold or Tap: Tightens beam spread, ramps scan speed & lifts tilt over 4s"
              >
                {buildupActive && (
                  <span
                    className="absolute inset-y-0 left-0 bg-amber-300/40 pointer-events-none"
                    style={{ width: `${Math.round(buildupProgress * 100)}%` }}
                  />
                )}
                <TrendingUp className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 relative z-10 ${buildupActive ? 'text-white' : 'text-amber-600'}`} />
                <span className="relative z-10 truncate">
                  {buildupActive
                    ? `BUILD ${Math.round(buildupProgress * 100)}%`
                    : t.buildUpBtn}
                </span>
              </button>

              {/* HEAVY DROP (Instant Trigger) */}
              <button
                type="button"
                onClick={handleHeavyDrop}
                className={`min-h-[22px] sm:min-h-[24px] lg:min-h-[32px] px-1.5 py-0.5 rounded-lg border font-display text-[8px] sm:text-[9px] lg:text-[9.5px] font-bold tracking-wide flex items-center justify-center gap-1 cursor-pointer transition-transform ${
                  dropFlashActive
                    ? 'bg-rose-600 border-rose-700 text-white shadow-md scale-[0.98]'
                    : 'bg-rose-50 hover:bg-rose-100 border-rose-300 text-rose-900'
                }`}
                title="Instant Trigger: Overdrive + X-Beams + CO2 Cryo + Flame Jets + Bass Punch"
              >
                <Zap className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${dropFlashActive ? 'text-white' : 'text-rose-600'}`} />
                <span className="truncate">{t.heavyDropBtn}</span>
              </button>

              {/* FAKE-OUT (Hold-to-95%-Blackout, instant snap back on release) */}
              <button
                type="button"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  onChangeConsole({ fakeoutHold: true });
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  onChangeConsole({ fakeoutHold: false });
                }}
                onPointerLeave={(e) => {
                  if (!e.currentTarget.hasPointerCapture?.(e.pointerId) && consoleState.fakeoutHold) {
                    onChangeConsole({ fakeoutHold: false });
                  }
                }}
                onPointerCancel={() => onChangeConsole({ fakeoutHold: false })}
                className={`min-h-[22px] sm:min-h-[24px] lg:min-h-[32px] px-1.5 py-0.5 rounded-lg border font-display text-[8px] sm:text-[9px] lg:text-[9.5px] font-bold tracking-wide flex items-center justify-center gap-1 touch-none cursor-pointer transition-colors ${
                  consoleState.fakeoutHold
                    ? 'bg-slate-900 border-slate-950 text-white shadow-inner scale-[0.98]'
                    : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-800'
                }`}
                title="Hold-to-Blackout: Drops stage & lasers to 95% darkness while held, snaps back on release"
              >
                <EyeOff className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${consoleState.fakeoutHold ? 'text-white' : 'text-slate-600'}`} />
                <span className="truncate">{t.fakeOutBtn}</span>
              </button>

              {/* TILT BEAT / KICK-SNARE SYNC + 140-170 BPM SELECTOR */}
              <div className="col-span-3 sm:col-span-1 landscape:col-span-1 flex flex-col xl:flex-row items-stretch gap-1 min-w-0">
                <button
                  type="button"
                  aria-pressed={Boolean(consoleState.tiltBeatAutoActive || consoleState.tiltKickSnareHold)}
                  title={`Short Tap: Toggle ${consoleState.tiltBeatBpm ?? 150} BPM Auto Vertical Tilt Sweep · Press & Hold: Real-time MP3 Kick & Snare Sync`}
                  onPointerDown={(e) => {
                    if (e.pointerType !== 'mouse') {
                      try {
                        e.currentTarget.setPointerCapture?.(e.pointerId);
                      } catch {
                        // ignore unsupported pointer capture
                      }
                    }
                    clearTiltSyncTimer();
                    tiltSyncPointerActiveRef.current = true;
                    tiltSyncHoldEngagedRef.current = false;
                    tiltSyncHoldTimerRef.current = window.setTimeout(() => {
                      tiltSyncHoldTimerRef.current = null;
                      if (!tiltSyncPointerActiveRef.current) return;
                      tiltSyncHoldEngagedRef.current = true;
                      onChangeConsole({ tiltKickSnareHold: true });
                    }, 250);
                  }}
                  onPointerUp={(e) => {
                    try {
                      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                        e.currentTarget.releasePointerCapture(e.pointerId);
                      }
                    } catch {
                      // ignore
                    }
                    clearTiltSyncTimer();
                    if (!tiltSyncPointerActiveRef.current) {
                      if (consoleState.tiltKickSnareHold) {
                        onChangeConsole({ tiltKickSnareHold: false });
                      }
                      return;
                    }
                    tiltSyncPointerActiveRef.current = false;
                    if (tiltSyncHoldEngagedRef.current) {
                      tiltSyncHoldEngagedRef.current = false;
                      onChangeConsole({ tiltKickSnareHold: false });
                    } else {
                      onChangeConsole({
                        tiltBeatAutoActive: !consoleState.tiltBeatAutoActive,
                        tiltBeatBpm: consoleState.tiltBeatBpm ?? 150,
                        tiltKickSnareHold: false,
                      });
                    }
                  }}
                  onPointerLeave={(e) => {
                    let captured = false;
                    try {
                      captured = Boolean(e.currentTarget.hasPointerCapture?.(e.pointerId));
                    } catch {
                      captured = false;
                    }
                    if (captured) return;
                    clearTiltSyncTimer();
                    if (tiltSyncHoldEngagedRef.current || consoleState.tiltKickSnareHold) {
                      tiltSyncPointerActiveRef.current = false;
                      tiltSyncHoldEngagedRef.current = false;
                      onChangeConsole({ tiltKickSnareHold: false });
                    } else {
                      tiltSyncPointerActiveRef.current = false;
                    }
                  }}
                  onPointerCancel={() => {
                    clearTiltSyncTimer();
                    tiltSyncPointerActiveRef.current = false;
                    if (tiltSyncHoldEngagedRef.current || consoleState.tiltKickSnareHold) {
                      tiltSyncHoldEngagedRef.current = false;
                      onChangeConsole({ tiltKickSnareHold: false });
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onChangeConsole({
                        tiltBeatAutoActive: !consoleState.tiltBeatAutoActive,
                        tiltBeatBpm: consoleState.tiltBeatBpm ?? 150,
                        tiltKickSnareHold: false,
                      });
                    }
                  }}
                  className={`flex-1 min-w-0 relative overflow-hidden min-h-[24px] xl:min-h-[34px] px-1.5 py-0.5 rounded-md border font-display text-[8px] xl:text-[8.5px] font-bold tracking-wide flex items-center justify-center gap-1 touch-none select-none cursor-pointer transition-all ${
                    consoleState.tiltKickSnareHold
                      ? 'bg-fuchsia-600 border-fuchsia-700 text-white shadow-md scale-[0.99]'
                      : consoleState.tiltBeatAutoActive
                      ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                      : 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-sky-900'
                  }`}
                >
                  {consoleState.tiltKickSnareHold && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 bg-white/15 animate-pulse pointer-events-none"
                    />
                  )}
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    aria-hidden="true"
                    className={`w-3.5 h-3.5 shrink-0 relative z-10 ${
                      consoleState.tiltKickSnareHold
                        ? 'text-white animate-pulse'
                        : consoleState.tiltBeatAutoActive
                        ? 'text-white'
                        : 'text-sky-600'
                    }`}
                  >
                    <path
                      d="M4 18V6M9 20V4M14 17V7M19 19V5"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeDasharray={consoleState.tiltBeatAutoActive || consoleState.tiltKickSnareHold ? '3 1.5' : undefined}
                    />
                    <path
                      d="M2 12c2.5-4 4.5 4 7 0s4.5-4 7 0 4.5 4 6-1"
                      stroke="currentColor"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.9"
                    />
                  </svg>

                  <span className="relative z-10 truncate">
                    {consoleState.tiltKickSnareHold
                      ? 'KICK & SNARE...'
                      : consoleState.tiltBeatAutoActive
                      ? `TILT · ${consoleState.tiltBeatBpm ?? 150}`
                      : t.tiltBeatBtn}
                  </span>

                  {consoleState.tiltKickSnareHold ? (
                    <span className="relative z-10 w-2 h-2 rounded-full bg-white animate-ping shrink-0" />
                  ) : consoleState.tiltBeatAutoActive ? (
                    <span className="relative z-10 w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                  ) : null}
                </button>

                {/* Compact 140-170 BPM Slider */}
                <div
                  className="shrink-0 flex flex-row xl:flex-col items-center xl:items-stretch justify-center gap-1.5 xl:gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-50 border border-slate-200 xl:min-w-[66px]"
                  title="Adjust Auto-Tilt Beat Tempo (140 - 170 BPM)"
                >
                  <div className="flex items-center justify-between gap-1 leading-none shrink-0">
                    <span className="text-[6.5px] font-display font-bold text-slate-500 uppercase">
                      BPM
                    </span>
                    <span className="font-mono-tabular text-[8px] font-bold text-sky-700">
                      {consoleState.tiltBeatBpm ?? 150}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={140}
                    max={170}
                    step={1}
                    aria-label="Tilt Beat BPM (140 to 170)"
                    value={consoleState.tiltBeatBpm ?? 150}
                    onChange={(e) =>
                      onChangeConsole({
                        tiltBeatBpm: Math.min(170, Math.max(140, parseInt(e.target.value, 10) || 150)),
                      })
                    }
                    className="flex-1 xl:flex-none w-full h-1.5 accent-sky-600 cursor-pointer"
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="h-px bg-slate-100 shrink-0" />

          <div className="flex items-center justify-between shrink-0">
            <span className="font-display text-[10px] font-bold text-slate-800 leading-tight">
              {t.instantFxTitle}
            </span>
            <span className="text-[8.5px] text-slate-400 leading-none">
              Hold / Fire
            </span>
          </div>

          <div className="grid grid-cols-3 shrink-0 xl:flex-1 xl:min-h-0 xl:grid-rows-3 gap-1">
            {/* STROBE */}
            <button
              type="button"
              onPointerDown={() => onChangeConsole({ manualStrobeHold: true })}
              onPointerUp={() => onChangeConsole({ manualStrobeHold: false })}
              onPointerLeave={() => {
                if (consoleState.manualStrobeHold) onChangeConsole({ manualStrobeHold: false });
              }}
              onPointerCancel={() => onChangeConsole({ manualStrobeHold: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.manualStrobeHold
                  ? 'bg-slate-950 border-sky-500 text-white ring-2 ring-sky-400 scale-[0.98]'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-300 text-slate-900'
              }`}
            >
              <Zap className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">STROBE</span>
            </button>

            {/* CO2 CRYO JET */}
            <button
              type="button"
              onPointerDown={() => {
                clearDropTimer();
                onChangeConsole({ cryoBurst: true });
              }}
              onPointerUp={() => onChangeConsole({ cryoBurst: false })}
              onPointerLeave={() => {
                if (consoleState.cryoBurst && dropTimerRef.current === null) {
                  onChangeConsole({ cryoBurst: false });
                }
              }}
              onPointerCancel={() => onChangeConsole({ cryoBurst: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.cryoBurst
                  ? 'bg-sky-600 border-sky-700 text-white shadow-sm scale-[0.98]'
                  : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
              }`}
            >
              <Wind className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">CRYO JET</span>
            </button>

            {/* COLD SPARKS */}
            <button
              type="button"
              onPointerDown={() => onChangeConsole({ sparksBurst: true })}
              onPointerUp={() => onChangeConsole({ sparksBurst: false })}
              onPointerLeave={() => {
                if (consoleState.sparksBurst) onChangeConsole({ sparksBurst: false });
              }}
              onPointerCancel={() => onChangeConsole({ sparksBurst: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.sparksBurst
                  ? 'bg-amber-500 border-amber-600 text-white shadow-sm scale-[0.98]'
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
              }`}
            >
              <Sparkles className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">SPARKS</span>
            </button>

            {/* FLAME JETS */}
            <button
              type="button"
              onPointerDown={() => {
                clearDropTimer();
                onChangeConsole({ flamesBurst: true });
              }}
              onPointerUp={() => onChangeConsole({ flamesBurst: false })}
              onPointerLeave={() => {
                if (consoleState.flamesBurst && dropTimerRef.current === null) {
                  onChangeConsole({ flamesBurst: false });
                }
              }}
              onPointerCancel={() => onChangeConsole({ flamesBurst: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.flamesBurst
                  ? 'bg-orange-600 border-orange-700 text-white shadow-sm scale-[0.98]'
                  : 'bg-orange-50 hover:bg-orange-100 border-orange-200 text-orange-900'
              }`}
            >
              <Flame className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">FLAME JETS</span>
            </button>

            {/* FLAME CANNON (Hold-to-Fire Festival Pyro Throwers) */}
            <button
              type="button"
              title="Hold to Fire: Launches tall volumetric stage fireballs, embers & smoke plumes with dynamic orange stage light"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                onChangeConsole({ flameCannonHold: true });
              }}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                onChangeConsole({ flameCannonHold: false });
              }}
              onPointerLeave={(e) => {
                if (!e.currentTarget.hasPointerCapture?.(e.pointerId) && consoleState.flameCannonHold) {
                  onChangeConsole({ flameCannonHold: false });
                }
              }}
              onPointerCancel={() => onChangeConsole({ flameCannonHold: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.flameCannonHold
                  ? 'bg-red-600 border-red-700 text-white shadow-sm scale-[0.98]'
                  : 'bg-rose-50 hover:bg-rose-100 border-rose-200 text-rose-900'
              }`}
            >
              <Flame className={`w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0 ${consoleState.flameCannonHold ? 'text-white' : 'text-orange-600'}`} />
              <span className="text-center leading-tight">FLAME CANNON</span>
            </button>

            {/* MEGA SMOKE (Hold or Tap Toggle) */}
            <button
              type="button"
              aria-pressed={consoleState.megaSmokeActive}
              title="Hold or Tap Toggle: Blasts thick billowing volumetric smoke clouds across stage & crowd"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture?.(e.pointerId);
                megaSmokeDownTimeRef.current = performance.now();
                megaSmokeWasActiveRef.current = Boolean(consoleState.megaSmokeActive);
                if (!consoleState.megaSmokeActive) {
                  onChangeConsole({ megaSmokeActive: true });
                }
              }}
              onPointerUp={(e) => {
                if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
                const heldMs = performance.now() - megaSmokeDownTimeRef.current;
                if (megaSmokeWasActiveRef.current || heldMs >= 280) {
                  onChangeConsole({ megaSmokeActive: false });
                }
              }}
              onPointerCancel={() => onChangeConsole({ megaSmokeActive: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.megaSmokeActive
                  ? 'bg-slate-700 border-slate-800 text-white shadow-sm scale-[0.98]'
                  : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-800'
              }`}
            >
              <CloudFog className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">MEGA SMOKE</span>
            </button>

            {/* SKY FIREWORKS (Tap Salvo Launch) */}
            <button
              type="button"
              title="Launches Gold Peony, Red/White Chrysanthemum & Cyan Willow fireworks high above the stage"
              onClick={handleLaunchFireworks}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none cursor-pointer transition-transform ${
                fwFlashActive
                  ? 'bg-fuchsia-600 border-fuchsia-700 text-white shadow-sm scale-[0.98]'
                  : 'bg-fuchsia-50 hover:bg-fuchsia-100 border-fuchsia-200 text-fuchsia-900'
              }`}
            >
              <Sparkles className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">FIREWORKS</span>
            </button>

            {/* AUDIENCE BLINDER */}
            <button
              type="button"
              onPointerDown={() => onChangeConsole({ manualBlinderHold: true })}
              onPointerUp={() => onChangeConsole({ manualBlinderHold: false })}
              onPointerLeave={() => {
                if (consoleState.manualBlinderHold) {
                  onChangeConsole({ manualBlinderHold: false });
                }
              }}
              onPointerCancel={() => onChangeConsole({ manualBlinderHold: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.manualBlinderHold
                  ? 'bg-amber-500 border-amber-600 text-white shadow-sm scale-[0.98]'
                  : 'bg-amber-50 hover:bg-amber-100 border-amber-200 text-amber-900'
              }`}
            >
              <Lightbulb className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">BLINDER</span>
            </button>

            {/* LASER OVERDRIVE */}
            <button
              type="button"
              onPointerDown={() => {
                clearDropTimer();
                onChangeConsole({ laserOverdriveHold: true });
              }}
              onPointerUp={() => onChangeConsole({ laserOverdriveHold: false })}
              onPointerLeave={() => {
                if (consoleState.laserOverdriveHold && dropTimerRef.current === null) {
                  onChangeConsole({ laserOverdriveHold: false });
                }
              }}
              onPointerCancel={() => onChangeConsole({ laserOverdriveHold: false })}
              className={`min-h-[25px] xl:min-h-[36px] px-0.5 xl:px-1 py-0.5 rounded-lg border font-display text-[6.5px] xl:text-[8.5px] font-bold tracking-tighter xl:tracking-tight flex flex-col items-center justify-center gap-0.5 leading-none touch-none cursor-pointer transition-transform ${
                consoleState.laserOverdriveHold
                  ? 'bg-sky-600 border-sky-700 text-white shadow-sm scale-[0.98]'
                  : 'bg-sky-50 hover:bg-sky-100 border-sky-200 text-sky-900'
              }`}
            >
              <Zap className="w-2.5 h-2.5 xl:w-3.5 xl:h-3.5 shrink-0" />
              <span className="text-center leading-tight">OVERDRIVE</span>
            </button>
          </div>

          {/* Arena Crowd & Special FX Quick Row */}
          <div className="grid grid-cols-4 gap-0.5 sm:gap-1 mt-0.5 sm:mt-1 shrink-0">
            <button
              type="button"
              aria-pressed={Boolean(consoleState.waterfallPyroActive)}
              onClick={() =>
                onChangeConsole({ waterfallPyroActive: !consoleState.waterfallPyroActive })
              }
              className={`min-h-[20px] px-1 py-0.5 rounded border font-display text-[6.5px] sm:text-[7.5px] font-bold tracking-tight uppercase cursor-pointer truncate transition-colors ${
                consoleState.waterfallPyroActive
                  ? 'bg-amber-500 border-amber-600 text-white'
                  : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
              }`}
            >
              WATERFALL
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeConsole({ streamersSeq: (consoleState.streamersSeq ?? 0) + 1 })
              }
              className="min-h-[20px] px-1 py-0.5 rounded border font-display text-[6.5px] sm:text-[7.5px] font-bold tracking-tight uppercase cursor-pointer truncate bg-fuchsia-50 border-fuchsia-200 text-fuchsia-800 hover:bg-fuchsia-100 transition-colors"
            >
              STREAMERS
            </button>
            <button
              type="button"
              aria-pressed={Boolean(consoleState.arenaBalloonsActive)}
              onClick={() =>
                onChangeConsole({ arenaBalloonsActive: !consoleState.arenaBalloonsActive })
              }
              className={`min-h-[20px] px-1 py-0.5 rounded border font-display text-[6.5px] sm:text-[7.5px] font-bold tracking-tight uppercase cursor-pointer truncate transition-colors ${
                consoleState.arenaBalloonsActive
                  ? 'bg-sky-600 border-sky-700 text-white'
                  : 'bg-sky-50 border-sky-200 text-sky-800 hover:bg-sky-100'
              }`}
            >
              BALLOONS
            </button>
            <button
              type="button"
              aria-pressed={(consoleState.wristbandMode ?? 'off') !== 'off'}
              onClick={() => {
                const order = ['off', 'wave', 'heart', 'ripple', 'beat_pulse'] as const;
                const cur = consoleState.wristbandMode ?? 'off';
                const next = order[(order.indexOf(cur) + 1) % order.length];
                onChangeConsole({ wristbandMode: next });
              }}
              className={`min-h-[20px] px-1 py-0.5 rounded border font-display text-[6.5px] sm:text-[7.5px] font-bold tracking-tight uppercase cursor-pointer truncate transition-colors ${
                (consoleState.wristbandMode ?? 'off') !== 'off'
                  ? 'bg-pink-600 border-pink-700 text-white'
                  : 'bg-pink-50 border-pink-200 text-pink-800 hover:bg-pink-100'
              }`}
            >
              {(consoleState.wristbandMode ?? 'off') === 'off'
                ? 'BANDS:OFF'
                : `BANDS:${(consoleState.wristbandMode ?? 'wave').replace('_pulse', '').toUpperCase()}`}
            </button>
          </div>
        </div>

        {/* BOTTOM / RIGHT PANEL: Pan / Tilt XY Pad + 6-Channel Pro DMX Faders Bank */}
        <div className="sm:col-span-4 lg:col-span-5 landscape:col-span-4 flex-1 min-h-[156px] sm:min-h-0 landscape:min-h-0 p-2 landscape:p-1.5 rounded-xl bg-white/95 border border-slate-200 shadow-[0_8px_24px_rgba(15,23,42,0.08)] grid grid-cols-[minmax(0,0.78fr)_minmax(0,1.45fr)] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.45fr)] gap-1.5 lg:gap-2 overflow-hidden">
          {/* 2D Pan / Tilt XY Pad */}
          <div className="min-h-0 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-0.5 shrink-0">
              <span className="font-display text-[9px] xl:text-[10.5px] font-bold text-slate-800 flex items-center gap-0.5 xl:gap-1 whitespace-nowrap leading-tight">
                <Crosshair className="w-2.5 h-2.5 xl:w-3 xl:h-3 text-sky-600 shrink-0" />
                <span>{t.xyAimTitle}</span>
              </span>
              <button
                type="button"
                onClick={handleHomeReset}
                aria-label={`${t.homeAimBtn} — ${t.fxResetAim}`}
                title={t.fxResetAim}
                className={`px-1 xl:px-2 py-0.5 rounded-md xl:rounded-lg border text-[7.5px] xl:text-[9px] font-display font-bold flex items-center gap-0.5 cursor-pointer shrink-0 leading-tight transition-colors ${
                  homeRamping
                    ? 'bg-sky-600 border-sky-600 text-white shadow-xs'
                    : 'bg-slate-50 hover:bg-sky-50 border-slate-200 hover:border-sky-300 text-slate-700'
                }`}
              >
                <span>{t.homeAimBtn}</span>
              </button>
            </div>

            <div
              ref={padRef}
              onPointerDown={(e) => {
                stopHomeRamp();
                padDraggingRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                updatePanTiltFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!padDraggingRef.current) return;
                updatePanTiltFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={() => {
                if (!padDraggingRef.current) return;
                padDraggingRef.current = false;
                onChangeConsole({
                  moverPanOffset: latestPadRef.current.pan,
                  moverTiltOffset: latestPadRef.current.tilt,
                });
              }}
              onPointerCancel={() => {
                if (!padDraggingRef.current) return;
                padDraggingRef.current = false;
                onChangeConsole({
                  moverPanOffset: latestPadRef.current.pan,
                  moverTiltOffset: latestPadRef.current.tilt,
                });
              }}
              aria-label="Pan Tilt XY Pad"
              className="relative flex-1 min-h-[56px] rounded-xl bg-slate-50/90 border border-slate-200 shadow-inner overflow-hidden touch-none cursor-crosshair hover:border-slate-300 transition-colors"
            >
              <div className="absolute inset-x-0 top-1/2 h-px bg-slate-200 pointer-events-none" />
              <div className="absolute inset-y-0 left-1/2 w-px bg-slate-200 pointer-events-none" />
              <div className="absolute inset-2.5 border border-dashed border-slate-300/70 rounded-lg pointer-events-none" />

              <div
                ref={dotRef}
                className="absolute w-4 h-4 -ml-2 -mt-2 rounded-full bg-sky-600 border-2 border-white shadow-[0_2px_8px_rgba(2,132,199,0.5)] pointer-events-none"
                style={{
                  left: `${(consoleState.moverPanOffset * 0.5 + 0.5) * 100}%`,
                  top: `${(consoleState.moverTiltOffset * 0.5 + 0.5) * 100}%`,
                }}
              />
              <span
                ref={coordsRef}
                className="absolute bottom-1.5 right-1.5 font-mono-tabular text-[8.5px] font-semibold text-slate-500 pointer-events-none"
              >
                X:{Math.round(consoleState.moverPanOffset * 100)} Y:
                {Math.round(consoleState.moverTiltOffset * 100)}
              </span>
            </div>
          </div>

          {/* 6-Channel Pro DMX Faders Bank */}
          <div className="min-h-0 flex flex-col gap-1">
            <span className="font-display text-[10px] sm:text-[10.5px] font-bold text-slate-800 shrink-0 leading-tight">
              {t.dmxFadersTitle}
            </span>
            <div className="flex-1 min-h-0 grid grid-cols-6 gap-0.5 lg:gap-1 px-0.5 lg:px-1.5 py-1 lg:py-1.5 rounded-xl bg-slate-50/90 border border-slate-200">
              <VerticalFader
                label={t.faderMaster}
                value={consoleState.masterDimmer}
                accentHex="#059669"
                onLiveChange={(next) => liveChange({ masterDimmer: next })}
                onChange={(next) => onChangeConsole({ masterDimmer: next })}
              />
              <VerticalFader
                label={t.faderTilt}
                value={consoleState.manualTiltHeight}
                accentHex="#d97706"
                onLiveChange={(next) => liveChange({ manualTiltHeight: next })}
                onChange={(next) => onChangeConsole({ manualTiltHeight: next })}
              />
              <VerticalFader
                label={t.faderSpread}
                value={spreadValue}
                accentHex="#7c3aed"
                onLiveChange={(next) => {
                  stopHomeRamp();
                  updateSpreadFader(next, false);
                }}
                onChange={(next) => {
                  stopHomeRamp();
                  updateSpreadFader(next, true);
                }}
              />
              <VerticalFader
                label={t.faderRotate}
                value={rotateValue}
                accentHex="#c026d3"
                onLiveChange={(next) => {
                  stopHomeRamp();
                  liveChange({ patternRotate: next });
                }}
                onChange={(next) => {
                  stopHomeRamp();
                  onChangeConsole({ patternRotate: next });
                }}
              />
              <VerticalFader
                label={t.faderSpeed}
                value={consoleState.movementSpeed}
                accentHex="#0284c7"
                onLiveChange={(next) => liveChange({ movementSpeed: next })}
                onChange={(next) => onChangeConsole({ movementSpeed: next })}
              />
              <VerticalFader
                label={t.faderHaze}
                value={consoleState.hazeDensity}
                accentHex="#64748b"
                onLiveChange={(next) => liveChange({ hazeDensity: next })}
                onChange={(next) => onChangeConsole({ hazeDensity: next })}
              />
            </div>
          </div>
        </div>
      </div>
      <DmxGroupManagerModal
        open={dmxManagerOpen}
        blocks={blocks}
        consoleState={consoleState}
        onClose={() => setDmxManagerOpen(false)}
        onChangeConsole={onChangeConsole}
        onBatchUpdateBlockCalibrations={onBatchUpdateBlockCalibrations}
      />
    </section>
  );
};
