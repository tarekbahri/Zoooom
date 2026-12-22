import {
  CATALOG_ITEMS,
  GRID_HALF_EXTENT,
  type BlockType,
  type BuilderCategory,
  type CatalogItem,
  type VoxelBlock,
} from '../types/stage';

export type CatalogQuickFilter = 'all' | 'essentials' | 'recent';

export const ESSENTIALS_BLOCK_TYPES: BlockType[] = [
  'stage_block',
  'truss_vertical',
  'truss_horizontal',
  'led_wall',
  'dj_deck',
  'line_array',
  'subwoofer',
  'kvant_spectrum',
  'beam_mover',
  'wash_mover',
  'blinder',
  'flame_cannon',
  'pyro_mortar_rack',
  'pyro_fan_rack',
  'cryo_jet',
  'haze_machine',
  'mojo_barrier',
];

const ESSENTIALS_SET = new Set<BlockType>(ESSENTIALS_BLOCK_TYPES);

const KEYWORD_ALIASES: Array<[string, string]> = [
  ['fireworks', 'firework pyro mortar mine shell rocket salve fireworks_fx'],
  ['firework', 'fireworks pyro mortar mine shell rocket'],
  ['pyro', 'fireworks mortar mine flame spark cannon'],
  ['ألعاب نارية', 'fireworks pyro mortar mine'],
  ['العاب نارية', 'fireworks pyro mortar mine'],
  ['نار', 'flame pyro fireworks'],
  ['شاشة', 'led screen wall display'],
  ['ليزر', 'laser kvant rti tarm'],
  ['سموك', 'haze smoke fog cryo'],
  ['دخان', 'haze smoke fog cryo'],
  ['سبكر', 'subwoofer speaker line array audio'],
  ['سماعة', 'subwoofer speaker line array monitor audio'],
  ['تراس', 'truss tower span rigging'],
  ['مسرح', 'stage deck riser stairs'],
  ['موفينغ', 'beam mover wash mover moving head'],
  ['اضاءة', 'lighting beam wash blinder strobe'],
  ['إضاءة', 'lighting beam wash blinder strobe'],
];

const EXTRA_SYNONYMS_BY_TYPE: Partial<Record<BlockType, string>> = {
  pyro_mortar_rack: 'fireworks aerial shells mortar launcher pyro',
  pyro_mine_box: 'fireworks mine comets pyro launcher',
  pyro_fan_rack: 'fireworks fan matrix launcher aerial pyro 8-shot',
  pyro_truss_pod: 'fireworks truss pod aerial overhead launcher pyro',
  flame_cannon: 'fire flame pyro thrower cannon fireball',
  flame_jet: 'fire flame pyro thrower',
  spark_fountain: 'cold sparks fountain pyro fireworks',
  plasma_spark_wheel: 'catherine wheel sparks pyro spinning',
  cryo_jet: 'co2 smoke cryo jet plume',
  aurora_cryo_gantry: 'co2 smoke cryo led gantry',
  co2_cryo_bazooka: 'co2 smoke cryo dual bazooka',
  haze_machine: 'smoke haze fog atmosphere',
  low_fog_chiller: 'dry ice floor smoke fog chiller',
  confetti_stadium_blower: 'confetti streamers party cannon',
  bubble_snow_machine: 'snow bubble sparkle blower',
  stage_block: 'stage deck platform floor riser',
  led_wall: 'led video screen wall display panel',
  truss_horizontal: 'truss span beam overhead rigging',
  truss_vertical: 'truss tower pillar column rigging',
  beam_mover: 'moving head beam light spot',
  wash_mover: 'moving head wash light flood',
  subwoofer: 'sub bass speaker audio pa',
  line_array: 'speaker pa hang line array audio',
  mojo_barrier: 'barricade fence crowd barrier front',
  rig_concrete_ballast: 'concrete ballast block counterweight truss tower anchor stage lab',
};

function expandSearchQuery(rawQuery: string): string[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const tokens = q.split(/\s+/).filter(Boolean);
  return tokens;
}

function itemSearchHaystack(item: CatalogItem): string {
  const extra = EXTRA_SYNONYMS_BY_TYPE[item.type] ?? '';
  return `${item.type} ${item.label} ${item.shortLabel} ${item.category} ${item.subGroup ?? ''} ${item.badge ?? ''} ${item.description} ${extra}`.toLowerCase();
}

export function matchesCatalogSearch(item: CatalogItem, rawQuery: string): boolean {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return true;

  let expandedTokens = expandSearchQuery(q);
  for (const [alias, replacement] of KEYWORD_ALIASES) {
    if (q.includes(alias)) {
      expandedTokens = expandedTokens.filter((tok) => !alias.includes(tok));
      // Require at least one keyword from replacement if exact Arabic/alias query was typed
      const repWords = replacement.split(/\s+/);
      const hay = itemSearchHaystack(item);
      if (repWords.some((w) => hay.includes(w))) {
        if (expandedTokens.length === 0) return true;
      } else if (expandedTokens.length === 0) {
        return false;
      }
    }
  }

  const hay = itemSearchHaystack(item);
  return expandedTokens.every((tok) => hay.includes(tok));
}

export interface FilterCatalogOptions {
  activeCategory: 'All' | BuilderCategory;
  activeSubGroup: string;
  searchQuery: string;
  quickFilter?: CatalogQuickFilter;
  recentTypes?: BlockType[];
  items?: CatalogItem[];
}

export function filterCatalogItems(opts: FilterCatalogOptions): CatalogItem[] {
  const source = opts.items ?? CATALOG_ITEMS;
  const q = opts.searchQuery.trim();
  const quick = opts.quickFilter ?? 'all';
  const recentOrder = new Map<BlockType, number>();
  (opts.recentTypes ?? []).forEach((t, idx) => recentOrder.set(t, idx));

  const filtered = source.filter((item) => {
    if (quick === 'essentials' && !ESSENTIALS_SET.has(item.type)) {
      return false;
    }
    if (quick === 'recent' && !recentOrder.has(item.type)) {
      return false;
    }
    if (q) {
      return matchesCatalogSearch(item, q);
    }
    if (opts.activeCategory !== 'All' && item.category !== opts.activeCategory) {
      return false;
    }
    if (opts.activeSubGroup !== 'All' && item.subGroup !== opts.activeSubGroup) {
      return false;
    }
    return true;
  });

  if (quick === 'recent') {
    filtered.sort(
      (a, b) => (recentOrder.get(a.type) ?? 999) - (recentOrder.get(b.type) ?? 999)
    );
  }
  return filtered;
}

export function computeCategoryCounts(
  items: CatalogItem[] = CATALOG_ITEMS
): Record<'All' | BuilderCategory, number> {
  const counts: Record<'All' | BuilderCategory, number> = {
    All: items.length,
    'Stage & LED': 0,
    Rigging: 0,
    'Pro Audio': 0,
    'Pro Lasers': 0,
    'Lighting & FX': 0,
    'Control Hubs': 0,
    'Crowd & Barriers': 0,
  };
  for (const item of items) {
    counts[item.category] = (counts[item.category] ?? 0) + 1;
  }
  return counts;
}

export const RECENT_GEAR_STORAGE_KEY = 'beyond3d_recent_gear_v1';
export const MAX_RECENT_GEAR = 8;

export function pushRecentGearType(
  prev: BlockType[],
  nextType: BlockType,
  maxItems: number = MAX_RECENT_GEAR
): BlockType[] {
  const next = [nextType, ...prev.filter((t) => t !== nextType)].slice(0, maxItems);
  return next;
}

export function loadRecentGearTypes(): BlockType[] {
  try {
    const raw = localStorage.getItem(RECENT_GEAR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const validSet = new Set(CATALOG_ITEMS.map((c) => c.type));
    return parsed.filter((t): t is BlockType => typeof t === 'string' && validSet.has(t as BlockType));
  } catch {
    return [];
  }
}

export function saveRecentGearTypes(types: BlockType[]): void {
  try {
    localStorage.setItem(RECENT_GEAR_STORAGE_KEY, JSON.stringify(types));
  } catch {
    // ignore storage quota
  }
}

export interface BackstageMortarPlacement {
  gx: number;
  gy: number;
  gz: number;
  rotY: number;
}

/**
 * Computes two safe ground-level backstage spots for `pyro_mortar_rack` launchers
 * behind existing stage structures (or at z = -8 on an empty grid), avoiding
 * collisions with placed blocks and staying within builder grid bounds.
 */
export function computeBackstageMortarPositions(
  blocks: VoxelBlock[],
  halfExtent: number = GRID_HALF_EXTENT
): [BackstageMortarPlacement, BackstageMortarPlacement] {
  let minStageZ = -4;
  let stageSpanX = 6;
  let foundBackstageRef = false;

  for (const b of blocks) {
    if (b.gz < 1.5) {
      if (!foundBackstageRef || b.gz < minStageZ) {
        minStageZ = b.gz;
        foundBackstageRef = true;
      }
      stageSpanX = Math.max(stageSpanX, Math.min(14, Math.abs(b.gx) + 2));
    }
  }

  const baseZ = Math.max(
    -halfExtent + 2,
    Math.min(-6, Math.round((minStageZ - 3.0) * 2) / 2)
  );
  const offsetX = Math.max(3.5, Math.min(8.5, Math.round(stageSpanX * 0.55 * 2) / 2));

  const isFree = (gx: number, gz: number) =>
    !blocks.some(
      (b) =>
        b.gy < 1.5 &&
        Math.abs(b.gx - gx) < 2.2 &&
        Math.abs(b.gz - gz) < 1.2
    );

  const pickSlot = (preferredX: number): BackstageMortarPlacement => {
    for (let dz = 0; dz <= 6; dz += 1.5) {
      const z = Math.max(-halfExtent + 2, baseZ - dz);
      if (isFree(preferredX, z)) {
        return { gx: preferredX, gy: 0, gz: z, rotY: 0 };
      }
    }
    return {
      gx: preferredX,
      gy: 0,
      gz: Math.max(-halfExtent + 2, baseZ - 3),
      rotY: 0,
    };
  };

  return [pickSlot(-offsetX), pickSlot(offsetX)];
}
