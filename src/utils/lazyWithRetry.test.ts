import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isChunkLoadError,
  loadModuleWithRetry,
  type RetryStorageLike,
} from './lazyWithRetry.ts';

test('isChunkLoadError identifies WebKit/Chrome/Firefox/Vite dynamic import errors', () => {
  assert.equal(isChunkLoadError(new TypeError('Importing a module script failed.')), true);
  assert.equal(
    isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/a.js')),
    true
  );
  assert.equal(
    isChunkLoadError(new Error('error loading dynamically imported module')),
    true
  );
  assert.equal(isChunkLoadError(new Error('Loading chunk 42 failed.')), true);
  assert.equal(isChunkLoadError(new Error('504 (Outdated Optimize Dep)')), true);
  assert.equal(isChunkLoadError(new ReferenceError('foo is not defined')), false);
});

test('loadModuleWithRetry recovers on transient WebKit module import failure', async () => {
  let attempts = 0;
  let reloadCalls = 0;
  const delays: number[] = [];
  const mod = await loadModuleWithRetry(
    async () => {
      attempts++;
      if (attempts < 3) {
        throw new TypeError('Importing a module script failed.');
      }
      return { ok: true };
    },
    {
      key: 'studio-test',
      maxRetries: 3,
      delaysMs: [10, 20, 30],
      wait: async (ms) => {
        delays.push(ms);
      },
      storage: null,
      reload: () => {
        reloadCalls++;
      },
    }
  );
  assert.deepEqual(mod, { ok: true });
  assert.equal(attempts, 3);
  assert.deepEqual(delays, [10, 20]);
  assert.equal(reloadCalls, 0);
});

test('loadModuleWithRetry triggers one-shot reload on exhausted chunk error and respects cooldown', async () => {
  const mem = new Map<string, string>();
  const storage: RetryStorageLike = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => {
      mem.set(k, v);
    },
  };
  let reloadCalls = 0;
  let clock = 100_000;

  await assert.rejects(
    loadModuleWithRetry(
      async () => {
        throw new TypeError('Importing a module script failed.');
      },
      {
        key: 'cooldown-test',
        maxRetries: 1,
        delaysMs: [5],
        reloadCooldownMs: 15_000,
        wait: async () => {},
        storage,
        reload: () => {
          reloadCalls++;
        },
        now: () => clock,
      }
    ),
    /Importing a module script failed/
  );
  assert.equal(reloadCalls, 1);

  // Within cooldown window -> does NOT reload again (prevents reload loops)
  clock += 2_000;
  await assert.rejects(
    loadModuleWithRetry(
      async () => {
        throw new TypeError('Importing a module script failed.');
      },
      {
        key: 'cooldown-test',
        maxRetries: 1,
        delaysMs: [5],
        reloadCooldownMs: 15_000,
        wait: async () => {},
        storage,
        reload: () => {
          reloadCalls++;
        },
        now: () => clock,
      }
    ),
    /Importing a module script failed/
  );
  assert.equal(reloadCalls, 1);
});
