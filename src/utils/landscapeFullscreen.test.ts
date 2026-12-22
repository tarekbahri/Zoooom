import test from 'node:test';
import assert from 'node:assert/strict';
import {
  enterLandscapeFullscreen,
  exitLandscapeFullscreen,
  formatFullscreenLabel,
  isNativeFullscreenActive,
  isPortraitViewport,
} from './landscapeFullscreen.ts';

test('isPortraitViewport detects portrait vs landscape dimensions accurately', () => {
  assert.equal(isPortraitViewport(390, 844), true);
  assert.equal(isPortraitViewport(844, 390), false);
  assert.equal(isPortraitViewport(1440, 900), false);
  assert.equal(isPortraitViewport(800, 800), false);
});

test('enterLandscapeFullscreen requests hide navigationUI and locks landscape orientation', async () => {
  const calls: string[] = [];
  const target = {
    async requestFullscreen(opts?: { navigationUI?: 'auto' | 'hide' | 'show' }) {
      calls.push(`fs:${opts?.navigationUI ?? 'none'}`);
    },
  };
  const screenObj = {
    orientation: {
      async lock(mode: 'landscape' | 'portrait' | 'any') {
        calls.push(`lock:${mode}`);
      },
    },
  };
  const res = await enterLandscapeFullscreen(target, { fullscreenElement: null }, screenObj);
  assert.deepEqual(res, {
    enteredNativeFs: true,
    lockedLandscape: true,
    useFallback: false,
  });
  assert.deepEqual(calls, ['fs:hide', 'lock:landscape']);
});

test('enterLandscapeFullscreen falls back to no-arg requestFullscreen and tolerates blocked orientation lock', async () => {
  const calls: string[] = [];
  let attempt = 0;
  const target = {
    async requestFullscreen(opts?: { navigationUI?: 'auto' | 'hide' | 'show' }) {
      attempt += 1;
      calls.push(`fs:${opts?.navigationUI ?? 'none'}`);
      if (attempt === 1) throw new Error('options rejected');
    },
  };
  const screenObj = {
    orientation: {
      async lock() {
        throw new Error('orientation lock unsupported');
      },
    },
  };
  const res = await enterLandscapeFullscreen(target, { fullscreenElement: null }, screenObj);
  assert.deepEqual(res, {
    enteredNativeFs: true,
    lockedLandscape: false,
    useFallback: false,
  });
  assert.deepEqual(calls, ['fs:hide', 'fs:none']);
});

test('enterLandscapeFullscreen enables immersive fallback when native fullscreen is unavailable (e.g. iOS Safari)', async () => {
  const res = await enterLandscapeFullscreen({}, { fullscreenElement: null }, {});
  assert.deepEqual(res, {
    enteredNativeFs: false,
    lockedLandscape: false,
    useFallback: true,
  });
});

test('exitLandscapeFullscreen unlocks orientation and exits native fullscreen cleanly', async () => {
  const calls: string[] = [];
  const doc = {
    fullscreenElement: {} as Element,
    async exitFullscreen() {
      calls.push('exit');
    },
  };
  const screenObj = {
    orientation: {
      unlock() {
        calls.push('unlock');
      },
    },
  };
  assert.equal(isNativeFullscreenActive(doc), true);
  await exitLandscapeFullscreen(doc, screenObj);
  assert.deepEqual(calls, ['unlock', 'exit']);
});

test('formatFullscreenLabel returns concise Arabic and English labels', () => {
  assert.equal(formatFullscreenLabel(false, true), 'ملء الشاشة بالعرض');
  assert.equal(formatFullscreenLabel(true, true), 'خروج من ملء الشاشة');
  assert.equal(formatFullscreenLabel(false, false), 'Landscape Fullscreen');
  assert.equal(formatFullscreenLabel(true, false), 'Exit Fullscreen');
});
