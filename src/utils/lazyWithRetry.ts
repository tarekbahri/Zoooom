import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

export interface RetryStorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface LoadModuleRetryOptions {
  key?: string;
  maxRetries?: number;
  delaysMs?: number[];
  reloadCooldownMs?: number;
  wait?: (ms: number) => Promise<void>;
  storage?: RetryStorageLike | null;
  reload?: (() => void) | null;
  now?: () => number;
}

const DEFAULT_DELAYS_MS = [350, 900, 1800];
const DEFAULT_COOLDOWN_MS = 15_000;

export function isChunkLoadError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'string'
        ? err
        : String(err ?? '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('importing a module script failed') ||
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('loading chunk') ||
    lower.includes('loading css chunk') ||
    lower.includes('outdated optimize dep') ||
    lower.includes('unable to preload css')
  );
}

function defaultWait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getSafeSessionStorage(): RetryStorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    // Ignore storage access errors in restricted iframes / Safari private mode
  }
  return null;
}

export async function clearBrowserModuleCachesAndReload(): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    } catch {
      // Ignore SW cleanup failures
    }
  }
  if (typeof window !== 'undefined' && 'caches' in window) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(
        keys
          .filter((k) => k.includes('workbox') || k.includes('precache'))
          .map((k) => window.caches.delete(k))
      );
    } catch {
      // Ignore cache cleanup failures
    }
  }
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

export async function loadModuleWithRetry<T>(
  importer: () => Promise<T>,
  options: LoadModuleRetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const delays = options.delaysMs ?? DEFAULT_DELAYS_MS;
  const cooldownMs = options.reloadCooldownMs ?? DEFAULT_COOLDOWN_MS;
  const wait = options.wait ?? defaultWait;
  const now = options.now ?? (() => Date.now());
  const storage = options.storage === undefined ? getSafeSessionStorage() : options.storage;
  const reload =
    options.reload === undefined
      ? typeof window !== 'undefined'
        ? () => window.location.reload()
        : null
      : options.reload;
  const storageKey = `cdbpro:chunk-reload:${options.key ?? 'default'}`;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await importer();
    } catch (err) {
      lastError = err;
      if (!isChunkLoadError(err)) {
        throw err;
      }
      if (attempt < maxRetries) {
        const delay = delays[Math.min(attempt, delays.length - 1)] ?? 600;
        await wait(delay);
      }
    }
  }

  if (isChunkLoadError(lastError) && reload) {
    let shouldReload = true;
    if (storage) {
      try {
        const prev = Number(storage.getItem(storageKey) ?? '0');
        if (Number.isFinite(prev) && prev > 0 && now() - prev < cooldownMs) {
          shouldReload = false;
        } else {
          storage.setItem(storageKey, String(now()));
        }
      } catch {
        // If sessionStorage throws, only reload once per page load via in-memory guard
        shouldReload = false;
      }
    }
    if (shouldReload) {
      reload();
      // Keep React Suspense waiting briefly while browser navigates/reloads
      await wait(4000);
    }
  }

  throw lastError;
}

export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  key?: string
): LazyExoticComponent<T> & { preload: () => Promise<void> } {
  let inflight: Promise<{ default: T }> | null = null;
  const load = () => {
    if (!inflight) {
      inflight = loadModuleWithRetry(importer, { key }).catch((err) => {
        // Clear cached rejected promise so manual retry can try importing again
        inflight = null;
        throw err;
      });
    }
    return inflight;
  };
  const LazyComp = lazy(load) as LazyExoticComponent<T> & { preload: () => Promise<void> };
  LazyComp.preload = async () => {
    try {
      await load();
    } catch {
      // Preload failures are non-fatal; actual render will retry cleanly
    }
  };
  return LazyComp;
}
