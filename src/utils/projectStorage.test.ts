import { beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyCueSlots } from '../stage/calibration';
import type { SavedStageProject } from '../types/stage';
import {
  deleteSavedProjectAsync,
  hydrateSavedProjectsFromIndexedDb,
  loadSavedProjects,
  mergeSavedProjects,
  persistSavedProjects,
  resetProjectStorageMemoryCache,
  upsertSavedProjectAsync,
  upsertSavedProjectSafe,
} from './projectStorage';

function makeDummyProject(id = 'proj-test-1', updatedAt = 1700000000000): SavedStageProject {
  return {
    version: 1,
    id,
    name: `Stage ${id}`,
    updatedAt,
    blocks: [],
    stageConfig: { shape: 'cube', scaleW: 2, scaleH: 1 },
    ledConfig: { width: 4, height: 2, useMedia: false, videoPlaying: true, mappingMode: 'unified' },
    trussConfig: { subType: 'truss_vertical', spanLength: 2, whiteCanopy: true },
    modelCalibrations: {},
    laserGroups: {},
    logoLasText: 'BEYOND3D',
    savedCues: createEmptyCueSlots(),
  };
}

function createFakeIdbFactory(initialValue?: unknown, forceErrorName?: string): {
  factory: IDBFactory;
  storeMap: Map<string, unknown>;
} {
  const storeMap = new Map<string, unknown>();
  if (initialValue !== undefined) {
    storeMap.set('saved_projects_list', initialValue);
  }

  const factory = {
    open: () => {
      const req: Record<string, unknown> = {
        result: null,
        onsuccess: null,
        onerror: null,
        onupgradeneeded: null,
        onblocked: null,
      };
      queueMicrotask(() => {
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore: () => ({}),
          close: () => undefined,
          transaction: (_store: string, _mode: string) => {
            const tx: Record<string, unknown> = {
              error: null,
              oncomplete: null,
              onerror: null,
              onabort: null,
              objectStore: () => ({
                get: (key: string) => {
                  const getReq: Record<string, unknown> = { result: undefined, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    getReq.result = storeMap.get(key);
                    if (typeof getReq.onsuccess === 'function') (getReq.onsuccess as () => void)();
                  });
                  return getReq;
                },
                put: (val: unknown, key: string) => {
                  const putReq: Record<string, unknown> = { error: null, onsuccess: null, onerror: null };
                  queueMicrotask(() => {
                    if (forceErrorName) {
                      const err = new Error('IDB error');
                      err.name = forceErrorName;
                      tx.error = err;
                      putReq.error = err;
                      if (typeof tx.onerror === 'function') (tx.onerror as () => void)();
                      return;
                    }
                    storeMap.set(key, val);
                    if (typeof tx.oncomplete === 'function') (tx.oncomplete as () => void)();
                  });
                  return putReq;
                },
              }),
            };
            return tx;
          },
        };
        req.result = db;
        if (typeof req.onupgradeneeded === 'function') (req.onupgradeneeded as () => void)();
        if (typeof req.onsuccess === 'function') (req.onsuccess as () => void)();
      });
      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return { factory, storeMap };
}

describe('projectStorage quota, migration & IndexedDB', () => {
  beforeEach(() => {
    resetProjectStorageMemoryCache();
  });

  it('returns ok=true when storage write succeeds', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      },
      removeItem: (k: string) => {
        mem.delete(k);
      },
    };
    const res = upsertSavedProjectSafe(makeDummyProject(), storage);
    assert.equal(res.ok, true);
    assert.equal(res.quotaExceeded, false);
    assert.equal(res.projects.length, 1);
  });

  it('detects QuotaExceededError cleanly without crashing', () => {
    const quotaStorage = {
      getItem: () => null,
      setItem: () => {
        const err = new Error('Storage quota exceeded');
        err.name = 'QuotaExceededError';
        throw err;
      },
      removeItem: () => undefined,
    };

    const pRes = persistSavedProjects([makeDummyProject()], quotaStorage);
    assert.equal(pRes.ok, false);
    assert.equal(pRes.quotaExceeded, true);

    const uRes = upsertSavedProjectSafe(makeDummyProject(), quotaStorage);
    assert.equal(uRes.ok, false);
    assert.equal(uRes.quotaExceeded, true);
    assert.equal(uRes.projects.length, 1);
  });

  it('flags non-quota write failures cleanly', () => {
    const blockedStorage = {
      setItem: () => {
        throw new Error('SecurityError');
      },
    };
    const res = persistSavedProjects([makeDummyProject()], blockedStorage);
    assert.equal(res.ok, false);
    assert.equal(res.quotaExceeded, false);
  });

  it('merges projects preferring latest updatedAt without duplicates', () => {
    const older = makeDummyProject('p1', 1000);
    const newer = { ...makeDummyProject('p1', 2500), name: 'Newer Stage' };
    const second = makeDummyProject('p2', 2000);
    const merged = mergeSavedProjects([older], [newer, second]);
    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, 'p1');
    assert.equal(merged[0].name, 'Newer Stage');
    assert.equal(merged[1].id, 'p2');
  });

  it('hydrates, upserts, and deletes cleanly against IndexedDB', async () => {
    const existing = [makeDummyProject('idb-1', 1200)];
    const { factory, storeMap } = createFakeIdbFactory(existing);

    const hydrated = await hydrateSavedProjectsFromIndexedDb(factory);
    assert.equal(hydrated.length, 1);
    assert.equal(hydrated[0].id, 'idb-1');
    assert.equal(loadSavedProjects().length, 1);

    const added = await upsertSavedProjectAsync(makeDummyProject('idb-2', 3000), factory);
    assert.equal(added.ok, true);
    assert.equal(added.backend, 'indexeddb');
    assert.equal(added.projects.length, 2);
    assert.equal((storeMap.get('saved_projects_list') as SavedStageProject[]).length, 2);

    const remaining = await deleteSavedProjectAsync('idb-1', factory);
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, 'idb-2');
    assert.equal((storeMap.get('saved_projects_list') as SavedStageProject[]).length, 1);
  });

  it('reports quotaExceeded when IndexedDB rejects writes with QuotaExceededError', async () => {
    const { factory } = createFakeIdbFactory([], 'QuotaExceededError');
    const res = await upsertSavedProjectAsync(makeDummyProject('idb-fail', 4000), factory);
    assert.equal(res.ok, false);
    assert.equal(res.quotaExceeded, true);
  });
});
