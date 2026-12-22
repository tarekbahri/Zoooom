import { createEmptyCueSlots } from '../stage/calibration';
import {
  ACTIVE_PROJECT_ID_KEY,
  PROJECTS_STORAGE_KEY,
  STAGE_STORAGE_KEY,
  type SavedStageProject,
  type VoxelBlock,
} from '../types/stage';

const PROJECTS_IDB_NAME = 'beyond3d_storage_v1';
const PROJECTS_IDB_STORE = 'projects';
const PROJECTS_IDB_KEY = 'saved_projects_list';
const PROJECTS_IDB_MIGRATED_KEY = 'beyond3d_idb_migrated_v1';

let memoryProjectsCache: SavedStageProject[] | null = null;

function sanitizeProjectsList(rawList: unknown): SavedStageProject[] {
  if (!Array.isArray(rawList)) return [];
  return (rawList as SavedStageProject[])
    .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.blocks))
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function resetProjectStorageMemoryCache(): void {
  memoryProjectsCache = null;
}

export function readLocalStorageProjects(
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): SavedStageProject[] {
  try {
    const target = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined);
    if (!target) return [];
    const raw = target.getItem(PROJECTS_STORAGE_KEY);
    if (raw) {
      const sanitized = sanitizeProjectsList(JSON.parse(raw));
      if (sanitized.length > 0 || raw.trim() === '[]') {
        return sanitized;
      }
    }

    // One-time read of legacy single-slot stage save if user previously saved one
    const legacyRaw = target.getItem(STAGE_STORAGE_KEY);
    if (legacyRaw) {
      const legacyBlocks = JSON.parse(legacyRaw);
      if (Array.isArray(legacyBlocks) && legacyBlocks.length > 0) {
        const migrated: SavedStageProject = {
          version: 1,
          id: 'legacy-stage-1',
          name: 'Saved Stage',
          updatedAt: Date.now(),
          blocks: legacyBlocks as VoxelBlock[],
          stageConfig: { shape: 'cube', scaleW: 2, scaleH: 1 },
          ledConfig: { width: 4, height: 2, useMedia: false, videoPlaying: true, mappingMode: 'unified' },
          trussConfig: { subType: 'truss_vertical', spanLength: 2, whiteCanopy: true },
          modelCalibrations: {},
          laserGroups: {},
          logoLasText: 'BEYOND3D',
          savedCues: createEmptyCueSlots(),
        };
        try {
          target.setItem(PROJECTS_STORAGE_KEY, JSON.stringify([migrated]));
        } catch {
          // ignore mirror quota on migration
        }
        return [migrated];
      }
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function loadSavedProjects(): SavedStageProject[] {
  if (memoryProjectsCache !== null) {
    return memoryProjectsCache;
  }
  const local = readLocalStorageProjects();
  if (local.length > 0) {
    memoryProjectsCache = local;
  }
  return local;
}

export interface PersistProjectsResult {
  ok: boolean;
  quotaExceeded: boolean;
  backend?: 'indexeddb' | 'localstorage' | 'none';
}

export interface UpsertSavedProjectResult extends PersistProjectsResult {
  projects: SavedStageProject[];
}

function isQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  const name = typeof e.name === 'string' ? e.name : '';
  const code = typeof e.code === 'number' ? e.code : -1;
  const msg = typeof e.message === 'string' ? e.message.toLowerCase() : '';
  return (
    name === 'QuotaExceededError' ||
    name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    code === 22 ||
    code === 1014 ||
    msg.includes('quota')
  );
}

export function persistSavedProjects(
  projects: SavedStageProject[],
  storage?: Pick<Storage, 'setItem'>
): PersistProjectsResult {
  try {
    const target = storage ?? localStorage;
    const sorted = [...projects].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
    target.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(sorted));
    return { ok: true, quotaExceeded: false, backend: 'localstorage' };
  } catch (err) {
    return { ok: false, quotaExceeded: isQuotaError(err), backend: 'none' };
  }
}

export function mergeSavedProjects(
  primary: readonly SavedStageProject[],
  secondary: readonly SavedStageProject[]
): SavedStageProject[] {
  const byId = new Map<string, SavedStageProject>();
  for (const p of secondary) {
    if (p && typeof p.id === 'string') byId.set(p.id, p);
  }
  for (const p of primary) {
    if (!p || typeof p.id !== 'string') continue;
    const prev = byId.get(p.id);
    if (!prev || (p.updatedAt ?? 0) >= (prev.updatedAt ?? 0)) {
      byId.set(p.id, p);
    }
  }
  return Array.from(byId.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

function resolveIdbFactory(override?: IDBFactory | null): IDBFactory | null {
  if (override !== undefined) return override;
  try {
    if (typeof window !== 'undefined' && window.indexedDB) {
      return window.indexedDB;
    }
  } catch {
    // ignore restricted environment errors
  }
  return null;
}

function openProjectsDb(idbFactory?: IDBFactory | null): Promise<IDBDatabase | null> {
  const factory = resolveIdbFactory(idbFactory);
  if (!factory) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = factory.open(PROJECTS_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROJECTS_IDB_STORE)) {
          db.createObjectStore(PROJECTS_IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function readProjectsFromIdb(
  idbFactory?: IDBFactory | null
): Promise<SavedStageProject[] | null> {
  const db = await openProjectsDb(idbFactory);
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PROJECTS_IDB_STORE, 'readonly');
      const store = tx.objectStore(PROJECTS_IDB_STORE);
      const req = store.get(PROJECTS_IDB_KEY);
      req.onsuccess = () => {
        const raw = req.result;
        db.close();
        if (raw === undefined || raw === null) {
          resolve(null);
        } else {
          resolve(sanitizeProjectsList(raw));
        }
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      try {
        db.close();
      } catch {
        // ignore close error
      }
      resolve(null);
    }
  });
}

export async function writeProjectsToIdb(
  projects: SavedStageProject[],
  idbFactory?: IDBFactory | null
): Promise<PersistProjectsResult> {
  const db = await openProjectsDb(idbFactory);
  if (!db) {
    return { ok: false, quotaExceeded: false, backend: 'none' };
  }
  const sorted = [...projects].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PROJECTS_IDB_STORE, 'readwrite');
      const store = tx.objectStore(PROJECTS_IDB_STORE);
      const req = store.put(sorted, PROJECTS_IDB_KEY);
      let settled = false;
      const finish = (res: PersistProjectsResult) => {
        if (settled) return;
        settled = true;
        try {
          db.close();
        } catch {
          // ignore
        }
        resolve(res);
      };
      tx.oncomplete = () => finish({ ok: true, quotaExceeded: false, backend: 'indexeddb' });
      tx.onerror = () =>
        finish({
          ok: false,
          quotaExceeded: isQuotaError(tx.error ?? req.error),
          backend: 'none',
        });
      tx.onabort = () =>
        finish({
          ok: false,
          quotaExceeded: isQuotaError(tx.error ?? req.error),
          backend: 'none',
        });
      req.onerror = () =>
        finish({
          ok: false,
          quotaExceeded: isQuotaError(req.error),
          backend: 'none',
        });
    } catch (err) {
      try {
        db.close();
      } catch {
        // ignore
      }
      resolve({ ok: false, quotaExceeded: isQuotaError(err), backend: 'none' });
    }
  });
}

function isIdbMigratedFlagSet(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(PROJECTS_IDB_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

function markIdbMigratedFlag(): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROJECTS_IDB_MIGRATED_KEY, '1');
    }
  } catch {
    // ignore
  }
}

export async function hydrateSavedProjectsFromIndexedDb(
  idbFactory?: IDBFactory | null
): Promise<SavedStageProject[]> {
  const idbList = await readProjectsFromIdb(idbFactory);
  const localList = readLocalStorageProjects();
  const currentMem = memoryProjectsCache ?? [];
  const alreadyMigrated = isIdbMigratedFlagSet();

  if (idbList === null) {
    // Either IndexedDB is unavailable or this is the first migration from localStorage
    const combined = mergeSavedProjects(currentMem, localList);
    memoryProjectsCache = combined;
    if (resolveIdbFactory(idbFactory) !== null) {
      const writeRes = await writeProjectsToIdb(combined, idbFactory);
      if (writeRes.ok) {
        markIdbMigratedFlag();
      }
    }
    return combined;
  }

  let authoritative: SavedStageProject[];
  if (!alreadyMigrated || (idbList.length === 0 && localList.length > 0)) {
    authoritative = mergeSavedProjects(mergeSavedProjects(currentMem, idbList), localList);
    const writeRes = await writeProjectsToIdb(authoritative, idbFactory);
    if (writeRes.ok) {
      markIdbMigratedFlag();
    }
  } else {
    authoritative = mergeSavedProjects(currentMem, idbList);
  }

  memoryProjectsCache = authoritative;
  // Best-effort sync to localStorage mirror (safe to ignore if larger than 5MB localStorage limit)
  persistSavedProjects(authoritative);
  return authoritative;
}

export function upsertSavedProjectSafe(
  project: SavedStageProject,
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
): UpsertSavedProjectResult {
  const existing = storage
    ? readLocalStorageProjects(storage)
    : loadSavedProjects();
  const next = existing.filter((p) => p.id !== project.id);
  next.unshift(project);

  if (!storage) {
    memoryProjectsCache = next;
  }

  const result = persistSavedProjects(next, storage);
  if (!storage && resolveIdbFactory() !== null) {
    void writeProjectsToIdb(next).then((res) => {
      if (res.ok) markIdbMigratedFlag();
    });
  }

  if (result.ok) {
    if (storage) {
      try {
        storage.setItem(ACTIVE_PROJECT_ID_KEY, project.id);
      } catch {
        // ignore active id write error when list write succeeded
      }
    } else {
      setStoredActiveProjectId(project.id);
    }
  }
  return {
    projects: next,
    ok: result.ok,
    quotaExceeded: result.quotaExceeded,
    backend: result.backend,
  };
}

export async function upsertSavedProjectAsync(
  project: SavedStageProject,
  idbFactory?: IDBFactory | null
): Promise<UpsertSavedProjectResult> {
  const existing = loadSavedProjects();
  const next = existing.filter((p) => p.id !== project.id);
  next.unshift(project);
  memoryProjectsCache = next;

  const localRes = persistSavedProjects(next);
  const hasIdb = resolveIdbFactory(idbFactory) !== null;
  const idbRes = hasIdb ? await writeProjectsToIdb(next, idbFactory) : null;

  if (idbRes?.ok) {
    markIdbMigratedFlag();
    setStoredActiveProjectId(project.id);
    return {
      projects: next,
      ok: true,
      quotaExceeded: false,
      backend: 'indexeddb',
    };
  }

  if (localRes.ok) {
    setStoredActiveProjectId(project.id);
    return {
      projects: next,
      ok: true,
      quotaExceeded: false,
      backend: 'localstorage',
    };
  }

  return {
    projects: next,
    ok: false,
    quotaExceeded: Boolean(idbRes?.quotaExceeded || localRes.quotaExceeded),
    backend: 'none',
  };
}

export async function deleteSavedProjectAsync(
  projectId: string,
  idbFactory?: IDBFactory | null
): Promise<SavedStageProject[]> {
  const next = loadSavedProjects().filter((p) => p.id !== projectId);
  memoryProjectsCache = next;
  persistSavedProjects(next);
  if (resolveIdbFactory(idbFactory) !== null) {
    const res = await writeProjectsToIdb(next, idbFactory);
    if (res.ok) markIdbMigratedFlag();
  }
  if (getStoredActiveProjectId() === projectId) {
    setStoredActiveProjectId(null);
  }
  return next;
}

export function getStoredActiveProjectId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_PROJECT_ID_KEY);
  } catch {
    return null;
  }
}

export function setStoredActiveProjectId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_PROJECT_ID_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_PROJECT_ID_KEY);
    }
  } catch {
    // ignore
  }
}

export function createProjectId(): string {
  return `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function exportProjectJsonFile(project: SavedStageProject): void {
  const safeBase =
    project.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'beyond3d-stage';
  const payload = JSON.stringify(project, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeBase}.beyond3d.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function normalizeSavedProject(
  parsed: Partial<SavedStageProject>,
  fallbackName = 'Imported Stage'
): SavedStageProject {
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.blocks)) {
    throw new Error('Invalid project data: missing stage blocks array.');
  }

  const cleanBlocks = parsed.blocks
    .filter(
      (b): b is VoxelBlock =>
        Boolean(b) &&
        typeof b.id === 'string' &&
        typeof b.type === 'string' &&
        typeof b.gx === 'number' &&
        typeof b.gy === 'number' &&
        typeof b.gz === 'number'
    )
    .map((b) => ({
      ...b,
      rotY: typeof b.rotY === 'number' && Number.isFinite(b.rotY) ? b.rotY : 0,
    }));

  return {
    version: 1,
    id: typeof parsed.id === 'string' && parsed.id.trim() ? parsed.id : createProjectId(),
    name:
      (typeof parsed.name === 'string' && parsed.name.trim()) ||
      fallbackName.replace(/\.(beyond3d\.)?json$/i, '') ||
      'Imported Stage',
    updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    blocks: cleanBlocks,
    stageConfig: parsed.stageConfig ?? { shape: 'cube', scaleW: 2, scaleH: 1 },
    ledConfig: {
      width: parsed.ledConfig?.width ?? 4,
      height: parsed.ledConfig?.height ?? 2,
      useMedia: parsed.ledConfig?.useMedia ?? false,
      videoPlaying: parsed.ledConfig?.videoPlaying ?? true,
      mappingMode: parsed.ledConfig?.mappingMode ?? 'unified',
    },
    trussConfig: parsed.trussConfig ?? {
      subType: 'truss_vertical',
      spanLength: 2,
      whiteCanopy: true,
    },
    modelCalibrations: parsed.modelCalibrations ?? {},
    laserGroups: parsed.laserGroups ?? {},
    logoLasText: typeof parsed.logoLasText === 'string' ? parsed.logoLasText : 'BEYOND3D',
    savedCues:
      Array.isArray(parsed.savedCues) &&
      parsed.savedCues.length === 8 &&
      parsed.savedCues.every((c) => Boolean(c) && typeof c.id === 'string')
        ? parsed.savedCues
        : createEmptyCueSlots(),
    activeControlMode: parsed.activeControlMode ?? null,
    floorPreset: parsed.floorPreset,
    skyMood: parsed.skyMood,
    venueSurrounding: parsed.venueSurrounding,
    syncedFromDisplay: Boolean(parsed.syncedFromDisplay),
    syncedAt: typeof parsed.syncedAt === 'number' ? parsed.syncedAt : undefined,
  };
}

export function parseImportedProjectJson(
  rawText: string,
  fallbackName = 'Imported Stage'
): SavedStageProject {
  const parsed = JSON.parse(rawText) as Partial<SavedStageProject> | VoxelBlock[];

  if (Array.isArray(parsed)) {
    return {
      version: 1,
      id: createProjectId(),
      name: fallbackName.replace(/\.(beyond3d\.)?json$/i, '') || 'Imported Stage',
      updatedAt: Date.now(),
      blocks: parsed,
      stageConfig: { shape: 'cube', scaleW: 2, scaleH: 1 },
      ledConfig: { width: 4, height: 2, useMedia: false, videoPlaying: true, mappingMode: 'unified' },
      trussConfig: { subType: 'truss_vertical', spanLength: 2, whiteCanopy: true },
      modelCalibrations: {},
      laserGroups: {},
      logoLasText: 'BEYOND3D',
      savedCues: createEmptyCueSlots(),
      activeControlMode: null,
    };
  }

  return normalizeSavedProject(parsed, fallbackName);
}
