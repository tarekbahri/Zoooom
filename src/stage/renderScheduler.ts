export type DevicePerformanceTier = 'software' | 'low_mobile' | 'mobile' | 'desktop';

export interface DeviceProbeInput {
  userAgent: string;
  maxTouchPoints: number;
  minViewportDim: number;
  devicePixelRatio: number;
  hardwareConcurrency: number;
  deviceMemory?: number;
  glRenderer: string;
  hwMaxAnisotropy: number;
  isSoftwareGl: boolean;
}

export interface DevicePerformanceProfile {
  tier: DevicePerformanceTier;
  isSoftwareGl: boolean;
  isMobile: boolean;
  pixelRatio: number;
  enableComposer: boolean;
  bloomResolutionScale: number;
  enableRoomEnv: boolean;
  reducedPointLights: boolean;
  maxAnisotropy: number;
  idleSleepDelayMs: number;
  targetFps: number;
  idleWakeIntervalMs: number;
  crowdDensityRatio: number;
  useFloorDetailMaps: boolean;
  thumbnailBatchSize: number;
}

export interface RenderDemandState {
  activeOutput: boolean;
  cinemaOrbit: boolean;
  cameraGoalActive: boolean;
  isOrbiting: boolean;
  activePointerCount: number;
  hasActiveFx: boolean;
  dropPunchTimer: number;
  audioPlaying: boolean;
  ledVideoPlaying: boolean;
  nowMs: number;
  awakeUntilMs: number;
}

const MOBILE_UA_RE = /Android|iPhone|iPad|iPod|Mobile/i;
const ANDROID_UA_RE = /Android/i;
const LOW_END_MOBILE_GPU_RE =
  /Mali-G51|Mali-G52|Mali-G31|Mali-T\d+|Adreno\s*\(TM\)\s*[345]\d\d|PowerVR/i;

export function detectDevicePerformanceProfile(
  input: DeviceProbeInput
): DevicePerformanceProfile {
  if (input.isSoftwareGl) {
    return {
      tier: 'software',
      isSoftwareGl: true,
      isMobile: false,
      pixelRatio: 1,
      enableComposer: false,
      bloomResolutionScale: 0.5,
      enableRoomEnv: true,
      reducedPointLights: false,
      maxAnisotropy: 1,
      idleSleepDelayMs: 450,
      targetFps: 30,
      idleWakeIntervalMs: 320,
      crowdDensityRatio: 1,
      useFloorDetailMaps: true,
      thumbnailBatchSize: 4,
    };
  }

  const isMobile =
    MOBILE_UA_RE.test(input.userAgent) ||
    (input.maxTouchPoints > 1 && input.minViewportDim <= 1024);

  const isLowGpu = LOW_END_MOBILE_GPU_RE.test(input.glRenderer);
  const isAndroid = ANDROID_UA_RE.test(input.userAgent);
  const lowMemory =
    typeof input.deviceMemory === 'number' &&
    input.deviceMemory > 0 &&
    input.deviceMemory <= 4;
  const lowCores =
    input.hardwareConcurrency > 0 && input.hardwareConcurrency <= 4;

  if (isMobile && (isLowGpu || (isAndroid && (lowMemory || lowCores)))) {
    return {
      tier: 'low_mobile',
      isSoftwareGl: false,
      isMobile: true,
      pixelRatio: 1,
      enableComposer: false,
      bloomResolutionScale: 0.5,
      enableRoomEnv: false,
      reducedPointLights: true,
      maxAnisotropy: 1,
      idleSleepDelayMs: 360,
      targetFps: 30,
      idleWakeIntervalMs: 1200,
      crowdDensityRatio: 0.42,
      useFloorDetailMaps: false,
      thumbnailBatchSize: 2,
    };
  }

  const safeDpr = Math.max(1, Number.isFinite(input.devicePixelRatio) ? input.devicePixelRatio : 1);

  if (isMobile) {
    // Keep all mobile devices cool & responsive (30fps avoids iPhone ProMotion 120Hz thermal runaway)
    return {
      tier: 'mobile',
      isSoftwareGl: false,
      isMobile: true,
      pixelRatio: 1,
      enableComposer: false,
      bloomResolutionScale: 0.5,
      enableRoomEnv: false,
      reducedPointLights: true,
      maxAnisotropy: 1,
      idleSleepDelayMs: 420,
      targetFps: 30,
      idleWakeIntervalMs: 900,
      crowdDensityRatio: 0.62,
      useFloorDetailMaps: false,
      thumbnailBatchSize: 2,
    };
  }

  return {
    tier: 'desktop',
    isSoftwareGl: false,
    isMobile: false,
    pixelRatio: Math.min(safeDpr, 1.5),
    enableComposer: true,
    bloomResolutionScale: 1,
    enableRoomEnv: true,
    reducedPointLights: false,
    maxAnisotropy: Math.min(4, Math.max(1, input.hwMaxAnisotropy || 1)),
    idleSleepDelayMs: 700,
    targetFps: 60,
    idleWakeIntervalMs: 240,
    crowdDensityRatio: 1,
    useFloorDetailMaps: true,
    thumbnailBatchSize: 4,
  };
}

export function shouldSkipFrameForTargetFps(
  elapsedSinceLastRenderMs: number,
  targetFps: number
): boolean {
  if (!Number.isFinite(targetFps) || targetFps <= 0 || targetFps >= 60) {
    return false;
  }
  const minIntervalMs = 1000 / targetFps;
  // Allow 1.5ms jitter tolerance so vsync callbacks aren't accidentally double-skipped
  return elapsedSinceLastRenderMs > 0 && elapsedSinceLastRenderMs < minIntervalMs - 1.5;
}

export function shouldKeepLoopAwake(state: RenderDemandState): boolean {
  return (
    state.activeOutput ||
    state.cinemaOrbit ||
    state.cameraGoalActive ||
    state.isOrbiting ||
    state.activePointerCount > 0 ||
    state.hasActiveFx ||
    state.dropPunchTimer > 0 ||
    state.audioPlaying ||
    state.ledVideoPlaying ||
    state.nowMs < state.awakeUntilMs
  );
}

export interface AdaptiveQualityState {
  avgFrameMs: number;
  slowStreak: number;
  fastStreak: number;
  dprDowngraded: boolean;
  bloomBypassed: boolean;
  shadowsBypassed: boolean;
  fogBypassed: boolean;
}

export interface AdaptiveQualityStepResult {
  dprChanged: boolean;
  shadowsChanged: boolean;
}

export function createAdaptiveQualityState(): AdaptiveQualityState {
  return {
    avgFrameMs: 16.7,
    slowStreak: 0,
    fastStreak: 0,
    dprDowngraded: false,
    bloomBypassed: false,
    shadowsBypassed: false,
    fogBypassed: false,
  };
}

export function stepAdaptiveQualityState(
  state: AdaptiveQualityState,
  rawDeltaMs: number,
  options: { isSoftwareGl: boolean; canDowngradeDpr: boolean }
): AdaptiveQualityStepResult {
  const result: AdaptiveQualityStepResult = {
    dprChanged: false,
    shadowsChanged: false,
  };
  if (rawDeltaMs <= 0 || rawDeltaMs >= 160) {
    return result;
  }

  state.avgFrameMs = state.avgFrameMs * 0.9 + rawDeltaMs * 0.1;

  if (state.avgFrameMs > 35) {
    state.slowStreak++;
    state.fastStreak = 0;

    if (
      state.slowStreak > 45 &&
      !state.dprDowngraded &&
      !options.isSoftwareGl &&
      options.canDowngradeDpr
    ) {
      state.dprDowngraded = true;
      state.slowStreak = 0;
      result.dprChanged = true;
    } else if (state.slowStreak > 55 && !state.bloomBypassed) {
      state.bloomBypassed = true;
      state.slowStreak = 0;
    } else if (state.slowStreak > 65 && (!state.shadowsBypassed || !state.fogBypassed)) {
      if (!state.shadowsBypassed) {
        state.shadowsBypassed = true;
        result.shadowsChanged = true;
      }
      state.fogBypassed = true;
      state.slowStreak = 0;
    }
  } else if (state.avgFrameMs < 19) {
    state.slowStreak = 0;
    state.fastStreak++;

    if (state.fastStreak > 180) {
      state.fastStreak = 0;
      if (state.fogBypassed || state.shadowsBypassed) {
        state.fogBypassed = false;
        if (state.shadowsBypassed) {
          state.shadowsBypassed = false;
          result.shadowsChanged = true;
        }
      } else if (state.bloomBypassed) {
        state.bloomBypassed = false;
      } else if (state.dprDowngraded) {
        state.dprDowngraded = false;
        result.dprChanged = true;
      }
    }
  } else {
    state.slowStreak = Math.max(0, state.slowStreak - 1);
    state.fastStreak = 0;
  }

  return result;
}

