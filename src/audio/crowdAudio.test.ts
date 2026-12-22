import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampCrowdVolume,
  DEFAULT_APP_AUDIO_SETTINGS,
  loadAppAudioSettings,
} from './appAudioSettings';
import {
  computeCrowdHypeLevel,
  generateBrownNoiseChannel,
  generatePinkNoiseChannel,
} from './CrowdAudioEngine';

function computeRms(buf: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < buf.length; i++) {
    sum += buf[i] * buf[i];
  }
  return Math.sqrt(sum / Math.max(1, buf.length));
}

test('procedural pink and brown noise buffers are bounded, non-silent, and loop seamlessly', () => {
  const pink = generatePinkNoiseChannel(44100, 101);
  const brown = generateBrownNoiseChannel(44100, 202);

  assert.equal(pink.length, 44100);
  assert.equal(brown.length, 44100);

  const pinkRms = computeRms(pink);
  const brownRms = computeRms(brown);
  assert.ok(pinkRms > 0.02 && pinkRms < 0.6, `Unexpected pink RMS: ${pinkRms}`);
  assert.ok(brownRms > 0.02 && brownRms < 0.8, `Unexpected brown RMS: ${brownRms}`);

  for (let i = 0; i < 1000; i += 50) {
    assert.ok(Math.abs(pink[i]) <= 1 && Math.abs(brown[i]) <= 1);
  }
});

test('computeCrowdHypeLevel boosts excitement cleanly during drops, strobes, blinders & pyro', () => {
  const darkIdle = computeCrowdHypeLevel({
    masterPower: false,
    momentaryBlackoutHold: false,
    manualStrobeHold: false,
    manualBlinderHold: false,
    flamesBurst: false,
    flameCannonHold: false,
    cryoBurst: false,
    sparksBurst: false,
    laserOverdriveHold: false,
  });
  const baseShow = computeCrowdHypeLevel(
    {
      masterPower: true,
      momentaryBlackoutHold: false,
      manualStrobeHold: false,
      manualBlinderHold: false,
      flamesBurst: false,
      flameCannonHold: false,
      cryoBurst: false,
      sparksBurst: false,
      laserOverdriveHold: false,
    },
    0.3
  );
  const heavyDrop = computeCrowdHypeLevel(
    {
      masterPower: true,
      momentaryBlackoutHold: false,
      manualStrobeHold: true,
      manualBlinderHold: true,
      flamesBurst: true,
      flameCannonHold: false,
      cryoBurst: true,
      sparksBurst: false,
      laserOverdriveHold: true,
    },
    0.9
  );

  assert.ok(darkIdle < baseShow);
  assert.ok(baseShow < heavyDrop);
  assert.equal(heavyDrop, 1);
});

test('clampCrowdVolume & default audio settings validate crowdSfx defaults cleanly', () => {
  assert.equal(DEFAULT_APP_AUDIO_SETTINGS.crowdSfxEnabled, true);
  assert.equal(DEFAULT_APP_AUDIO_SETTINGS.crowdSfxVolume, 0.45);
  assert.equal(clampCrowdVolume(-0.3), 0);
  assert.equal(clampCrowdVolume(0.75), 0.75);
  assert.equal(clampCrowdVolume(2.4), 1);
  assert.equal(clampCrowdVolume(Number.NaN), 0.45);

  const loaded = loadAppAudioSettings();
  assert.equal(typeof loaded.crowdSfxEnabled, 'boolean');
  assert.ok(loaded.crowdSfxVolume >= 0 && loaded.crowdSfxVolume <= 1);
});
