import type { ConsoleState } from '../types/stage';
import { clampCrowdVolume } from './appAudioSettings';

function createPrng(seed: number): () => number {
  let state = (seed >>> 0) || 1337;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function applyLoopCrossfade(samples: Float32Array, crossfadeSamples = 2048): void {
  const n = samples.length;
  const cf = Math.min(crossfadeSamples, Math.floor(n / 6));
  if (cf <= 0) return;
  for (let i = 0; i < cf; i++) {
    const t = i / cf;
    const head = samples[i];
    const tail = samples[n - cf + i];
    samples[i] = head * t + tail * (1 - t);
    samples[n - cf + i] = tail * t + head * (1 - t);
  }
}

/**
 * Generates seamless Paul-Kellet pink noise channel (zero external files).
 */
export function generatePinkNoiseChannel(length: number, seed = 42): Float32Array {
  const out = new Float32Array(length);
  const rand = createPrng(seed);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
    b6 = white * 0.115926;
    out[i] = Math.max(-1, Math.min(1, pink));
  }
  applyLoopCrossfade(out);
  return out;
}

/**
 * Generates seamless warm brown noise channel for distant stadium low-end crowd roar.
 */
export function generateBrownNoiseChannel(length: number, seed = 99): Float32Array {
  const out = new Float32Array(length);
  const rand = createPrng(seed);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = rand() * 2 - 1;
    last = (last + 0.024 * white) / 1.024;
    out[i] = Math.max(-1, Math.min(1, last * 3.1));
  }
  applyLoopCrossfade(out);
  return out;
}

/**
 * Evaluates current show hype intensity [0..1] from ConsoleState triggers & live audio energy.
 */
export function computeCrowdHypeLevel(
  consoleState: Pick<
    ConsoleState,
    | 'masterPower'
    | 'momentaryBlackoutHold'
    | 'manualStrobeHold'
    | 'manualBlinderHold'
    | 'flamesBurst'
    | 'flameCannonHold'
    | 'cryoBurst'
    | 'sparksBurst'
    | 'laserOverdriveHold'
  >,
  audioEnergy = 0
): number {
  if (!consoleState.masterPower || consoleState.momentaryBlackoutHold) {
    return 0.08;
  }

  let hype = 0.22 + Math.max(0, Math.min(0.4, audioEnergy * 0.42));
  if (consoleState.manualBlinderHold) hype += 0.32;
  if (consoleState.manualStrobeHold) hype += 0.24;
  if (consoleState.laserOverdriveHold) hype += 0.22;
  if (consoleState.flamesBurst || consoleState.flameCannonHold) hype += 0.28;
  if (consoleState.cryoBurst) hype += 0.18;
  if (consoleState.sparksBurst) hype += 0.16;

  return Number(Math.min(1, hype).toFixed(3));
}

export class CrowdAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private bedGain: GainNode | null = null;
  private cheerBusGain: GainNode | null = null;
  private brownFilter: BiquadFilterNode | null = null;
  private pinkFilter: BiquadFilterNode | null = null;
  private brownSource: AudioBufferSourceNode | null = null;
  private pinkSource: AudioBufferSourceNode | null = null;
  private lfoFilter: OscillatorNode | null = null;
  private lfoGainOsc: OscillatorNode | null = null;
  private pinkBuffer: AudioBuffer | null = null;
  private brownBuffer: AudioBuffer | null = null;

  private enabled = true;
  private volume = 0.45;
  private active = false;
  private unlocked = false;
  private hasCrowd = true;
  private currentHype = 0.15;

  private lastDropSeq = 0;
  private lastFireworksSeq = 0;
  private lastCheerTriggerAt = 0;
  private wasHighFxActive = false;
  private pendingBurstTimer: number | null = null;

  private ensureGraph(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      const ctx = new Ctor({ latencyHint: 'playback' });
      this.ctx = ctx;

      // Dynamics compressor guarantees smooth organic swells without ever clipping
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.04;
      comp.release.value = 0.35;
      this.compressor = comp;

      const master = ctx.createGain();
      master.gain.value = 0.0001;
      this.masterGain = master;

      const bedGain = ctx.createGain();
      bedGain.gain.value = 0.55;
      this.bedGain = bedGain;

      const cheerBus = ctx.createGain();
      cheerBus.gain.value = 0.9;
      this.cheerBusGain = cheerBus;

      // Stadium spatial slapback delay on cheers & ambient roar
      const stadiumDelay = ctx.createDelay(0.6);
      stadiumDelay.delayTime.value = 0.18;
      const stadiumFb = ctx.createGain();
      stadiumFb.gain.value = 0.24;
      const stadiumDamp = ctx.createBiquadFilter();
      stadiumDamp.type = 'lowpass';
      stadiumDamp.frequency.value = 1800;

      bedGain.connect(comp);
      cheerBus.connect(comp);
      cheerBus.connect(stadiumDelay);
      stadiumDelay.connect(stadiumDamp);
      stadiumDamp.connect(stadiumFb);
      stadiumFb.connect(stadiumDelay);
      stadiumDamp.connect(comp);

      comp.connect(master);
      master.connect(ctx.destination);

      // Generate stereo procedural pink & brown buffers (6 seconds seamless loops)
      const sr = ctx.sampleRate || 44100;
      const len = sr * 6;

      const pinkBuf = ctx.createBuffer(2, len, sr);
      pinkBuf.getChannelData(0).set(generatePinkNoiseChannel(len, 101));
      pinkBuf.getChannelData(1).set(generatePinkNoiseChannel(len, 202));
      this.pinkBuffer = pinkBuf;

      const brownBuf = ctx.createBuffer(2, len, sr);
      brownBuf.getChannelData(0).set(generateBrownNoiseChannel(len, 303));
      brownBuf.getChannelData(1).set(generateBrownNoiseChannel(len, 404));
      this.brownBuffer = brownBuf;

      // Ambient bed nodes
      const brownSrc = ctx.createBufferSource();
      brownSrc.buffer = brownBuf;
      brownSrc.loop = true;
      const brownFilt = ctx.createBiquadFilter();
      brownFilt.type = 'lowpass';
      brownFilt.frequency.value = 360;
      brownFilt.Q.value = 0.65;
      const brownLevel = ctx.createGain();
      brownLevel.gain.value = 0.72;
      brownSrc.connect(brownFilt);
      brownFilt.connect(brownLevel);
      brownLevel.connect(bedGain);
      brownSrc.start();
      this.brownSource = brownSrc;
      this.brownFilter = brownFilt;

      const pinkSrc = ctx.createBufferSource();
      pinkSrc.buffer = pinkBuf;
      pinkSrc.loop = true;
      const pinkFilt = ctx.createBiquadFilter();
      pinkFilt.type = 'bandpass';
      pinkFilt.frequency.value = 640;
      pinkFilt.Q.value = 0.62;
      const pinkLevel = ctx.createGain();
      pinkLevel.gain.value = 0.24;
      pinkSrc.connect(pinkFilt);
      pinkFilt.connect(pinkLevel);
      pinkLevel.connect(bedGain);
      pinkSrc.start();
      this.pinkSource = pinkSrc;
      this.pinkFilter = pinkFilt;

      // Subtle slow LFOs breathing across thousands of open-air voices
      const lfoF = ctx.createOscillator();
      lfoF.type = 'sine';
      lfoF.frequency.value = 0.14;
      const lfoFGain = ctx.createGain();
      lfoFGain.gain.value = 110;
      lfoF.connect(lfoFGain);
      lfoFGain.connect(pinkFilt.frequency);
      lfoF.start();
      this.lfoFilter = lfoF;

      const lfoG = ctx.createOscillator();
      lfoG.type = 'sine';
      lfoG.frequency.value = 0.23;
      const lfoGGain = ctx.createGain();
      lfoGGain.gain.value = 0.08;
      lfoG.connect(lfoGGain);
      lfoGGain.connect(bedGain.gain);
      lfoG.start();
      this.lfoGainOsc = lfoG;
    }
    return this.ctx;
  }

  private applyMasterGain() {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const shouldSound = this.enabled && this.hasCrowd && this.unlocked;
    const target = shouldSound ? Math.max(0.0001, this.volume * 0.55) : 0.0001;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(target, now, shouldSound ? 0.28 : 0.12);
  }

  public async unlockAndStart(): Promise<boolean> {
    this.unlocked = true;
    if (!this.enabled || !this.hasCrowd) return false;
    const ctx = this.ensureGraph();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        return false;
      }
    }
    if (ctx.state !== 'running') return false;
    this.active = true;
    this.applyMasterGain();
    return true;
  }

  public setEnabled(nextEnabled: boolean) {
    this.enabled = Boolean(nextEnabled);
    if (this.enabled && this.unlocked) {
      void this.unlockAndStart();
    } else {
      this.applyMasterGain();
    }
  }

  public setVolume(nextVol: number) {
    this.volume = clampCrowdVolume(nextVol);
    this.applyMasterGain();
  }

  public setHasCrowd(hasCrowd: boolean) {
    this.hasCrowd = hasCrowd;
    this.applyMasterGain();
  }

  /**
   * Triggers a rich procedural crowd cheering swell + applause burst envelope.
   */
  public triggerCheerBurst(intensity = 0.85, durationSec = 3.2) {
    if (!this.enabled || !this.hasCrowd || !this.unlocked) return;
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running' || !this.cheerBusGain || !this.pinkBuffer) return;

    const nowMs = Date.now();
    if (nowMs - this.lastCheerTriggerAt < 950) return;
    this.lastCheerTriggerAt = nowMs;

    const now = ctx.currentTime;
    const clampedInt = Math.max(0.25, Math.min(1.25, intensity));
    const attack = 0.22;
    const peakHold = Math.max(0.45, durationSec * 0.28);
    const tail = Math.max(1.2, durationSec * 0.72);

    // 1. Vocal Crowd Cheer Formants (3 resonant formants surging upward)
    const cheerSrc = ctx.createBufferSource();
    cheerSrc.buffer = this.pinkBuffer;
    cheerSrc.loop = true;
    cheerSrc.playbackRate.value = 0.94 + Math.random() * 0.14;

    const cheerEnv = ctx.createGain();
    cheerEnv.gain.setValueAtTime(0.0001, now);
    cheerEnv.gain.linearRampToValueAtTime(0.42 * clampedInt, now + attack);
    cheerEnv.gain.setValueAtTime(0.38 * clampedInt, now + attack + peakHold);
    cheerEnv.gain.exponentialRampToValueAtTime(0.0001, now + attack + peakHold + tail);

    const formantFreqs = [440, 880, 1580];
    const formantQs = [1.4, 1.8, 1.5];
    for (let f = 0; f < formantFreqs.length; f++) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(formantFreqs[f] * 0.9, now);
      bp.frequency.linearRampToValueAtTime(formantFreqs[f] * 1.15, now + attack + 0.35);
      bp.frequency.linearRampToValueAtTime(formantFreqs[f] * 0.95, now + attack + peakHold + tail);
      bp.Q.value = formantQs[f];
      const fg = ctx.createGain();
      fg.gain.value = f === 0 ? 0.55 : f === 1 ? 0.45 : 0.28;
      cheerSrc.connect(bp);
      bp.connect(fg);
      fg.connect(cheerEnv);
    }

    cheerEnv.connect(this.cheerBusGain);
    cheerSrc.start(now, Math.random() * 3.0);
    cheerSrc.stop(now + attack + peakHold + tail + 0.15);

    // 2. Rapid Multi-Hand Applause Clatter Layer (2.1kHz crisp clap bursts modulated by LFO)
    const clapSrc = ctx.createBufferSource();
    clapSrc.buffer = this.pinkBuffer;
    clapSrc.loop = true;
    clapSrc.playbackRate.value = 1.35 + Math.random() * 0.2;

    const clapHp = ctx.createBiquadFilter();
    clapHp.type = 'bandpass';
    clapHp.frequency.value = 2150;
    clapHp.Q.value = 1.05;

    const clapEnv = ctx.createGain();
    clapEnv.gain.setValueAtTime(0.0001, now);
    clapEnv.gain.linearRampToValueAtTime(0.24 * clampedInt, now + attack + 0.15);
    clapEnv.gain.exponentialRampToValueAtTime(0.0001, now + attack + peakHold + tail * 0.9);

    const clapFlutter = ctx.createOscillator();
    clapFlutter.type = 'triangle';
    clapFlutter.frequency.value = 13.5 + Math.random() * 4;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0.08 * clampedInt;
    clapFlutter.connect(flutterDepth);
    flutterDepth.connect(clapEnv.gain);

    clapSrc.connect(clapHp);
    clapHp.connect(clapEnv);
    clapEnv.connect(this.cheerBusGain);

    clapFlutter.start(now);
    clapSrc.start(now, Math.random() * 2.5);
    clapFlutter.stop(now + attack + peakHold + tail + 0.1);
    clapSrc.stop(now + attack + peakHold + tail + 0.1);
  }

  /**
   * Synchronizes continuous arena roar brightness & detects high-energy drop/FX events.
   */
  public syncConsoleAndEnergy(consoleState: ConsoleState, audioEnergy = 0) {
    const hype = computeCrowdHypeLevel(consoleState, audioEnergy);
    this.currentHype = hype;

    if (this.ctx && this.ctx.state === 'running' && this.brownFilter && this.pinkFilter && this.bedGain) {
      const now = this.ctx.currentTime;
      this.brownFilter.frequency.setTargetAtTime(280 + hype * 260, now, 0.25);
      this.pinkFilter.frequency.setTargetAtTime(540 + hype * 380, now, 0.25);
      this.bedGain.gain.setTargetAtTime(0.4 + hype * 0.45, now, 0.25);
    }

    const dropSeq = consoleState.heavyDropSeq ?? 0;
    const fwSeq = consoleState.fireworksSeq ?? 0;
    const highFxActive = Boolean(
      consoleState.masterPower &&
        !consoleState.momentaryBlackoutHold &&
        (consoleState.manualStrobeHold ||
          consoleState.manualBlinderHold ||
          consoleState.flamesBurst ||
          consoleState.flameCannonHold ||
          consoleState.cryoBurst ||
          consoleState.sparksBurst ||
          consoleState.laserOverdriveHold)
    );

    if (dropSeq > this.lastDropSeq && this.lastDropSeq >= 0) {
      this.lastDropSeq = dropSeq;
      if (dropSeq > 0) {
        this.triggerCheerBurst(1.1, 3.8);
      }
    }
    if (fwSeq > this.lastFireworksSeq && this.lastFireworksSeq >= 0) {
      this.lastFireworksSeq = fwSeq;
      if (fwSeq > 0) {
        this.triggerCheerBurst(1.0, 3.5);
      }
    }
    if (highFxActive && !this.wasHighFxActive) {
      this.triggerCheerBurst(0.85, 2.8);
    } else if (hype > 0.78 && Date.now() - this.lastCheerTriggerAt > 4800) {
      this.triggerCheerBurst(0.7, 2.5);
    }
    this.wasHighFxActive = highFxActive;
  }

  public getDebugState() {
    return {
      active: this.active,
      enabled: this.enabled,
      volume: this.volume,
      unlocked: this.unlocked,
      currentHype: this.currentHype,
    };
  }

  public stop() {
    if (this.pendingBurstTimer !== null) {
      window.clearTimeout(this.pendingBurstTimer);
      this.pendingBurstTimer = null;
    }
    this.active = false;
    this.applyMasterGain();
  }

  public dispose() {
    this.stop();
    const stopNode = (n: { stop: () => void } | null) => {
      if (!n) return;
      try {
        n.stop();
      } catch {
        // ignore
      }
    };
    stopNode(this.brownSource);
    stopNode(this.pinkSource);
    stopNode(this.lfoFilter);
    stopNode(this.lfoGainOsc);
    this.brownSource = null;
    this.pinkSource = null;
    this.lfoFilter = null;
    this.lfoGainOsc = null;
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
  }
}
