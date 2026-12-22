import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createAdaptiveQualityState,
  detectDevicePerformanceProfile,
  shouldKeepLoopAwake,
  shouldSkipFrameForTargetFps,
  stepAdaptiveQualityState,
  type RenderDemandState,
} from './renderScheduler.ts';

function baseDemand(overrides: Partial<RenderDemandState> = {}): RenderDemandState {
  return {
    activeOutput: false,
    cinemaOrbit: false,
    cameraGoalActive: false,
    isOrbiting: false,
    activePointerCount: 0,
    hasActiveFx: false,
    dropPunchTimer: 0,
    audioPlaying: false,
    ledVideoPlaying: false,
    nowMs: 2000,
    awakeUntilMs: 1000,
    ...overrides,
  };
}

test('detectDevicePerformanceProfile classifies Huawei Y9 2019 (Mali-G51) as low_mobile', () => {
  const profile = detectDevicePerformanceProfile({
    userAgent: 'Mozilla/5.0 (Linux; Android 9; JKM-LX1) AppleWebKit/537.36 Chrome/120.0.0.0 Mobile Safari/537.36',
    maxTouchPoints: 5,
    minViewportDim: 360,
    devicePixelRatio: 3,
    hardwareConcurrency: 8,
    deviceMemory: 4,
    glRenderer: 'ARM -- Mali-G51',
    hwMaxAnisotropy: 16,
    isSoftwareGl: false,
  });

  assert.equal(profile.tier, 'low_mobile');
  assert.equal(profile.isMobile, true);
  assert.equal(profile.pixelRatio, 1);
  assert.equal(profile.enableComposer, false);
  assert.equal(profile.enableRoomEnv, false);
  assert.equal(profile.reducedPointLights, true);
  assert.equal(profile.maxAnisotropy, 1);
  assert.equal(profile.targetFps, 30);
  assert.equal(profile.idleWakeIntervalMs, 1200);
  assert.equal(profile.crowdDensityRatio, 0.42);
  assert.equal(profile.useFloorDetailMaps, false);
  assert.equal(profile.thumbnailBatchSize, 2);
});

test('detectDevicePerformanceProfile keeps iPhone cool without multi-pass bloom or PMREM', () => {
  const profile = detectDevicePerformanceProfile({
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
    maxTouchPoints: 5,
    minViewportDim: 390,
    devicePixelRatio: 3,
    hardwareConcurrency: 6,
    glRenderer: 'Apple GPU',
    hwMaxAnisotropy: 16,
    isSoftwareGl: false,
  });

  assert.equal(profile.tier, 'mobile');
  assert.equal(profile.isMobile, true);
  assert.equal(profile.pixelRatio, 1);
  assert.equal(profile.enableComposer, false);
  assert.equal(profile.enableRoomEnv, false);
  assert.equal(profile.reducedPointLights, true);
  assert.equal(profile.maxAnisotropy, 1);
  assert.equal(profile.targetFps, 30);
  assert.equal(profile.idleWakeIntervalMs, 900);
  assert.equal(profile.crowdDensityRatio, 0.62);
  assert.equal(profile.useFloorDetailMaps, false);
  assert.equal(profile.thumbnailBatchSize, 2);
});

test('detectDevicePerformanceProfile preserves desktop quality and handles software WebGL', () => {
  const desktop = detectDevicePerformanceProfile({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/124.0.0.0 Safari/537.36',
    maxTouchPoints: 0,
    minViewportDim: 900,
    devicePixelRatio: 2,
    hardwareConcurrency: 12,
    deviceMemory: 16,
    glRenderer: 'ANGLE (NVIDIA RTX 4070)',
    hwMaxAnisotropy: 16,
    isSoftwareGl: false,
  });
  assert.equal(desktop.tier, 'desktop');
  assert.equal(desktop.pixelRatio, 1.5);
  assert.equal(desktop.bloomResolutionScale, 1);
  assert.equal(desktop.maxAnisotropy, 4);
  assert.equal(desktop.targetFps, 60);
  assert.equal(desktop.crowdDensityRatio, 1);
  assert.equal(desktop.useFloorDetailMaps, true);

  const software = detectDevicePerformanceProfile({
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) HeadlessChrome/124.0.0.0',
    maxTouchPoints: 0,
    minViewportDim: 900,
    devicePixelRatio: 2,
    hardwareConcurrency: 4,
    glRenderer: 'Google SwiftShader',
    hwMaxAnisotropy: 1,
    isSoftwareGl: true,
  });
  assert.equal(software.tier, 'software');
  assert.equal(software.pixelRatio, 1);
  assert.equal(software.enableComposer, false);
  assert.equal(software.enableRoomEnv, true);
});

test('shouldSkipFrameForTargetFps paces mobile frame rates with jitter tolerance', () => {
  assert.equal(shouldSkipFrameForTargetFps(8, 60), false);
  assert.equal(shouldSkipFrameForTargetFps(16, 30), true);
  assert.equal(shouldSkipFrameForTargetFps(32, 30), false);
  assert.equal(shouldSkipFrameForTargetFps(12, 40), true);
  assert.equal(shouldSkipFrameForTargetFps(24, 40), false);
  assert.equal(shouldSkipFrameForTargetFps(0, 30), false);
});

test('shouldKeepLoopAwake sleeps when static in Builder/Blackout and wakes on activity', () => {
  assert.equal(shouldKeepLoopAwake(baseDemand()), false);
  assert.equal(shouldKeepLoopAwake(baseDemand({ activeOutput: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ cinemaOrbit: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ cameraGoalActive: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ isOrbiting: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ activePointerCount: 1 })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ hasActiveFx: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ audioPlaying: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ ledVideoPlaying: true })), true);
  assert.equal(shouldKeepLoopAwake(baseDemand({ nowMs: 1000, awakeUntilMs: 1500 })), true);
});

test('stepAdaptiveQualityState degrades DPR, bloom, and shadows under load and recovers when FPS stabilizes', () => {
  const state = createAdaptiveQualityState();

  // Sustained slow frames (~20fps -> 50ms) trigger DPR -> bloom -> shadows/fog step-downs
  for (let i = 0; i < 200; i++) {
    stepAdaptiveQualityState(state, 50, { isSoftwareGl: false, canDowngradeDpr: true });
  }
  assert.equal(state.dprDowngraded, true);
  assert.equal(state.bloomBypassed, true);
  assert.equal(state.shadowsBypassed, true);
  assert.equal(state.fogBypassed, true);

  // Sustained fast frames (~60fps -> 16ms) recover fog/shadows -> bloom -> DPR step by step
  for (let i = 0; i < 620; i++) {
    stepAdaptiveQualityState(state, 16, { isSoftwareGl: false, canDowngradeDpr: true });
  }
  assert.equal(state.fogBypassed, false);
  assert.equal(state.shadowsBypassed, false);
  assert.equal(state.bloomBypassed, false);
  assert.equal(state.dprDowngraded, false);
});


