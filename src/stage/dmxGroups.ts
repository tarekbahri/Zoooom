import {
  getDefaultDmxGroup,
  type ActiveDmxGroups,
  type BlockType,
  type ConsoleState,
  type DmxGroupDef,
  type DmxGroupId,
  type FixtureCalibration,
  type VoxelBlock,
} from '../types/stage';
import { isRfxConfigurableType } from './fxSetupHelpers';

export const MIN_DMX_GROUPS = 1;
export const MAX_DMX_GROUPS = 16;

export const DMX_GROUP_COLOR_PALETTE: string[] = [
  '#0284c7', // Sky Blue
  '#d97706', // Amber
  '#059669', // Emerald
  '#c026d3', // Fuchsia
  '#e11d48', // Rose
  '#7c3aed', // Violet
  '#0891b2', // Cyan
  '#ea580c', // Orange
];

export const DEFAULT_DMX_GROUP_DEFS: DmxGroupDef[] = [
  { id: 'A', label: 'Group 1', color: '#0284c7' },
  { id: 'B', label: 'Group 2', color: '#d97706' },
  { id: 'C', label: 'Group 3', color: '#059669' },
  { id: 'D', label: 'Group 4', color: '#c026d3' },
];

export function resolveDmxGroupDefs(
  consoleState?: Pick<ConsoleState, 'dmxGroupDefs'> | null
): DmxGroupDef[] {
  const raw = consoleState?.dmxGroupDefs;
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_DMX_GROUP_DEFS;
  }
  const seen = new Set<string>();
  const cleaned: DmxGroupDef[] = [];
  for (const g of raw) {
    if (!g || typeof g.id !== 'string' || !g.id.trim() || seen.has(g.id)) continue;
    seen.add(g.id);
    cleaned.push({
      id: g.id,
      label: typeof g.label === 'string' && g.label.trim() ? g.label.trim() : g.id,
      color: typeof g.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(g.color)
        ? g.color
        : DMX_GROUP_COLOR_PALETTE[cleaned.length % DMX_GROUP_COLOR_PALETTE.length],
    });
    if (cleaned.length >= MAX_DMX_GROUPS) break;
  }
  return cleaned.length > 0 ? cleaned : DEFAULT_DMX_GROUP_DEFS;
}

export function ensureDmxGroupsActiveMap(
  defs: DmxGroupDef[],
  current?: ActiveDmxGroups | null
): ActiveDmxGroups {
  const next: ActiveDmxGroups = { ...(current ?? {}) };
  for (const g of defs) {
    if (next[g.id] === undefined) {
      next[g.id] = true;
    }
  }
  return next;
}

function pickNextGroupId(existing: DmxGroupDef[]): DmxGroupId {
  const used = new Set(existing.map((g) => g.id));
  for (let code = 65; code <= 90; code++) {
    const letter = String.fromCharCode(code);
    if (!used.has(letter)) return letter;
  }
  let idx = existing.length + 1;
  while (used.has(`G${idx}`)) idx++;
  return `G${idx}`;
}

export function createNextDmxGroup(
  existing: DmxGroupDef[],
  customLabel?: string
): { defs: DmxGroupDef[]; created: DmxGroupDef } | null {
  if (existing.length >= MAX_DMX_GROUPS) return null;
  const id = pickNextGroupId(existing);
  const num = existing.length + 1;
  const created: DmxGroupDef = {
    id,
    label: customLabel?.trim() || `Group ${num}`,
    color: DMX_GROUP_COLOR_PALETTE[existing.length % DMX_GROUP_COLOR_PALETTE.length],
  };
  return {
    defs: [...existing, created],
    created,
  };
}

export function removeDmxGroup(
  defs: DmxGroupDef[],
  removeId: DmxGroupId,
  activeMap?: ActiveDmxGroups | null
): {
  defs: DmxGroupDef[];
  dmxGroups: ActiveDmxGroups;
  fallbackId: DmxGroupId;
} | null {
  if (defs.length <= MIN_DMX_GROUPS) return null;
  const nextDefs = defs.filter((g) => g.id !== removeId);
  if (nextDefs.length === defs.length || nextDefs.length === 0) return null;
  const fallbackId = nextDefs[0].id;
  const nextMap: ActiveDmxGroups = { ...(activeMap ?? {}) };
  delete nextMap[removeId];
  return {
    defs: nextDefs,
    dmxGroups: ensureDmxGroupsActiveMap(nextDefs, nextMap),
    fallbackId,
  };
}

export function renameDmxGroup(
  defs: DmxGroupDef[],
  id: DmxGroupId,
  label: string
): DmxGroupDef[] {
  const safe = label.trim().slice(0, 22);
  return defs.map((g) => (g.id === id ? { ...g, label: safe || g.label } : g));
}

export function recolorDmxGroup(
  defs: DmxGroupDef[],
  id: DmxGroupId,
  color: string
): DmxGroupDef[] {
  if (!/^#[0-9a-f]{3,8}$/i.test(color)) return defs;
  return defs.map((g) => (g.id === id ? { ...g, color } : g));
}

export function resolveBlockDmxGroup(
  block: Pick<VoxelBlock, 'type' | 'calibration'>,
  defs: DmxGroupDef[],
  modelCalibrations?: Partial<Record<BlockType, Partial<FixtureCalibration>>>
): DmxGroupId {
  const raw =
    block.calibration?.dmxGroup ??
    modelCalibrations?.[block.type]?.dmxGroup ??
    getDefaultDmxGroup(block.type);
  if (defs.some((g) => g.id === raw)) return raw;
  return defs[0]?.id ?? 'A';
}

export function countMembersPerDmxGroup(
  blocks: VoxelBlock[],
  defs: DmxGroupDef[],
  modelCalibrations?: Partial<Record<BlockType, Partial<FixtureCalibration>>>
): Record<DmxGroupId, number> {
  const counts: Record<DmxGroupId, number> = {};
  for (const g of defs) counts[g.id] = 0;
  for (const b of blocks) {
    if (!isRfxConfigurableType(b.type)) continue;
    const gid = resolveBlockDmxGroup(b, defs, modelCalibrations);
    counts[gid] = (counts[gid] ?? 0) + 1;
  }
  return counts;
}

export function buildGroupAssignmentPatch(
  blockIds: string[],
  targetGroupId: DmxGroupId
): Record<string, Partial<FixtureCalibration>> {
  const patch: Record<string, Partial<FixtureCalibration>> = {};
  for (const id of blockIds) {
    patch[id] = { dmxGroup: targetGroupId };
  }
  return patch;
}

export function buildReassignRemovedGroupPatch(
  blocks: VoxelBlock[],
  removedGroupId: DmxGroupId,
  fallbackGroupId: DmxGroupId,
  modelCalibrations?: Partial<Record<BlockType, Partial<FixtureCalibration>>>
): Record<string, Partial<FixtureCalibration>> {
  const patch: Record<string, Partial<FixtureCalibration>> = {};
  for (const b of blocks) {
    if (!isRfxConfigurableType(b.type)) continue;
    const raw =
      b.calibration?.dmxGroup ??
      modelCalibrations?.[b.type]?.dmxGroup ??
      getDefaultDmxGroup(b.type);
    if (raw === removedGroupId) {
      patch[b.id] = { dmxGroup: fallbackGroupId };
    }
  }
  return patch;
}
