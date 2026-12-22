import type { CueSnapshot } from '../types/stage';
import { createEmptyCueSlots } from '../stage/calibration';

export const CUE_SHOW_FILE_SCHEMA = 'cdbpro-cue-show-v1';

export interface CueShowFile {
  schema: typeof CUE_SHOW_FILE_SCHEMA;
  projectName: string;
  exportedAt: string;
  defaultFadeSec: number;
  cues: CueSnapshot[];
}

export function clampCueFadeSec(value: number | undefined, fallback = 1.5): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.round(Math.max(0, Math.min(10, value)) * 10) / 10;
}

export function normalizeCueName(name: string, id: number): string {
  const cleaned = String(name ?? '').trim().slice(0, 40);
  return cleaned || `Cue ${id}`;
}

export function reorderCueList(cues: readonly CueSnapshot[], fromIndex: number, toIndex: number): CueSnapshot[] {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= cues.length ||
    toIndex >= cues.length
  ) {
    return [...cues];
  }
  const next = [...cues];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next.map((cue, idx) => ({ ...cue, id: idx + 1 }));
}

export function getNextOccupiedCueIndex(
  cues: readonly CueSnapshot[],
  activeCueId: number | null,
  dir: 1 | -1
): number {
  const occupiedIndices: number[] = [];
  for (let i = 0; i < cues.length; i++) {
    if (cues[i]?.occupied) occupiedIndices.push(i);
  }
  if (occupiedIndices.length === 0) return -1;
  const currentIdx = cues.findIndex((c) => c.id === activeCueId && c.occupied);
  if (currentIdx < 0) {
    return dir > 0 ? occupiedIndices[0] : occupiedIndices[occupiedIndices.length - 1];
  }
  const pos = occupiedIndices.indexOf(currentIdx);
  const nextPos = (pos + dir + occupiedIndices.length) % occupiedIndices.length;
  return occupiedIndices[nextPos];
}

export function serializeCueShowFile(options: {
  projectName: string;
  defaultFadeSec: number;
  cues: readonly CueSnapshot[];
}): string {
  const payload: CueShowFile = {
    schema: CUE_SHOW_FILE_SCHEMA,
    projectName: String(options.projectName || 'CDBPRO Show').trim().slice(0, 64),
    exportedAt: new Date().toISOString(),
    defaultFadeSec: clampCueFadeSec(options.defaultFadeSec, 1.5),
    cues: options.cues.map((c, idx) => ({
      ...c,
      id: idx + 1,
      name: normalizeCueName(c.name, idx + 1),
      fadeSec: c.fadeSec !== undefined ? clampCueFadeSec(c.fadeSec, 1.5) : undefined,
      activeGroups: { ...c.activeGroups },
      dmxGroups: { ...c.dmxGroups },
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function parseCueShowFile(rawJson: string): {
  ok: true;
  projectName: string;
  defaultFadeSec: number;
  cues: CueSnapshot[];
  occupiedCount: number;
} | {
  ok: false;
  error: string;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Invalid JSON file.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid cue show structure.' };
  }
  const obj = parsed as Partial<CueShowFile> & { cues?: unknown };
  const rawCues = Array.isArray(obj) ? obj : Array.isArray(obj.cues) ? obj.cues : null;
  if (!rawCues) {
    return { ok: false, error: 'No cues array found in file.' };
  }

  const baseSlots = createEmptyCueSlots();
  const minCount = Math.max(8, Math.min(32, rawCues.length));
  const merged: CueSnapshot[] = [];

  for (let i = 0; i < minCount; i++) {
    const template = baseSlots[i] ?? { ...baseSlots[0], id: i + 1, name: `Cue ${i + 1}`, occupied: false };
    const candidate = rawCues[i] as Partial<CueSnapshot> | undefined;
    if (!candidate || typeof candidate !== 'object') {
      merged.push({ ...template, id: i + 1, name: `Cue ${i + 1}` });
      continue;
    }
    const id = i + 1;
    merged.push({
      ...template,
      ...candidate,
      id,
      name: normalizeCueName(typeof candidate.name === 'string' ? candidate.name : template.name, id),
      occupied: Boolean(candidate.occupied),
      fadeSec:
        typeof candidate.fadeSec === 'number' && Number.isFinite(candidate.fadeSec)
          ? clampCueFadeSec(candidate.fadeSec, 1.5)
          : undefined,
      activeGroups: {
        ...template.activeGroups,
        ...(candidate.activeGroups ?? {}),
      },
      dmxGroups: {
        ...template.dmxGroups,
        ...(candidate.dmxGroups ?? {}),
      },
    });
  }

  const occupiedCount = merged.filter((c) => c.occupied).length;
  return {
    ok: true,
    projectName:
      !Array.isArray(obj) && typeof obj.projectName === 'string' && obj.projectName.trim()
        ? obj.projectName.trim().slice(0, 64)
        : 'Imported Show',
    defaultFadeSec:
      !Array.isArray(obj) && typeof obj.defaultFadeSec === 'number'
        ? clampCueFadeSec(obj.defaultFadeSec, 1.5)
        : 1.5,
    cues: merged,
    occupiedCount,
  };
}
