import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CATALOG_ITEMS,
  FIREWORK_LAUNCHER_MODELS,
  FIREWORK_STYLE_OPTIONS,
  GRID_HALF_EXTENT,
  isFireworkLauncherModel,
  isFireworkMortarType,
  type VoxelBlock,
} from '../types/stage';
import {
  computeBackstageMortarPositions,
  computeCategoryCounts,
  filterCatalogItems,
  pushRecentGearType,
} from './catalogBrowser';
import { planGroundedFireworkSalvo } from './arenaFxSystems';
import { computeSolidWorldBox, createVoxelBlockInstance } from './fixtureBuilders';
import { countFireworkLaunchers, filterBlocksByFxTab, getFxSimpleTabForType } from './fxSetupHelpers';
import { instantiateStageTemplate } from './stageTemplates';

test('zero-void fireworks rule: planGroundedFireworkSalvo returns empty array when no physical launchers exist', () => {
  const emptyPlan = planGroundedFireworkSalvo([], {
    preferredStyle: 'auto',
    altitudeScale: 1.0,
    salvoCounter: 0,
  });
  assert.deepEqual(emptyPlan, []);
});

test('grounded fireworks launch strictly from placed physical mortar/mine/fan/truss anchors and respect style + altitude', () => {
  const anchors = [
    { x: -5, y: 1.06, z: -8, dirX: 0, dirY: 1, dirZ: 0, isFan: false },
    { x: 5, y: 0.94, z: -8, dirX: 0, dirY: 1, dirZ: 0, isFan: true },
    { x: 0, y: 0.48, z: -1, dirX: 0, dirY: 1, dirZ: 0, isMine: true },
  ];

  const lowPlan = planGroundedFireworkSalvo(anchors, {
    preferredStyle: 'crimson_chrysanthemum',
    altitudeScale: 0.75,
    salvoCounter: 0,
    rng: () => 0.5,
  });
  const highPlan = planGroundedFireworkSalvo(anchors, {
    preferredStyle: 'crimson_chrysanthemum',
    altitudeScale: 1.35,
    salvoCounter: 0,
    rng: () => 0.5,
  });

  assert.ok(lowPlan.length >= 6);
  assert.ok(lowPlan.every((s) => s.style === 'crimson_chrysanthemum'));

  // Every scheduled shell must originate strictly at one of the placed anchor coordinates (no phantom void coords)
  for (const s of lowPlan) {
    const nearAnchor = anchors.some(
      (a) =>
        Math.abs(s.launchX - a.x) <= 0.3 &&
        Math.abs(s.launchY - a.y) <= 0.01 &&
        Math.abs(s.launchZ - a.z) <= 0.2
    );
    assert.ok(nearAnchor, `Shell originated away from placed anchors: (${s.launchX}, ${s.launchY}, ${s.launchZ})`);
  }

  assert.ok(highPlan[0].vy > lowPlan[0].vy, 'Higher altitude scale must produce higher launch velocity');
});

test('all 4 firework launcher types build valid floor-safe 3D meshes and register in catalog & FX Setup pyro tab', () => {
  const glowTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  glowTex.needsUpdate = true;

  assert.equal(FIREWORK_LAUNCHER_MODELS.length, 2);
  assert.equal(isFireworkLauncherModel('pyro_fan_rack'), true);
  assert.equal(isFireworkLauncherModel('pyro_truss_pod'), true);

  for (const type of ['pyro_mortar_rack', 'pyro_mine_box', 'pyro_fan_rack', 'pyro_truss_pod'] as const) {
    assert.equal(isFireworkMortarType(type), true);
    assert.equal(getFxSimpleTabForType(type), 'pyro');

    const cat = CATALOG_ITEMS.find((c) => c.type === type);
    assert.ok(cat, `Missing catalog item for ${type}`);
    assert.equal(cat.category, 'Lighting & FX');
    assert.equal(cat.subGroup, 'Fireworks & Pyro');

    const inst = createVoxelBlockInstance(
      { id: `fw-${type}`, type, gx: 0, gy: 0, gz: 0, rotY: 0 },
      glowTex
    );
    const box = computeSolidWorldBox(inst.root);
    assert.ok(!box.isEmpty());
    assert.ok(box.min.y >= -0.02, `${type} clips below floor: minY=${box.min.y}`);
    inst.dispose();
  }

  glowTex.dispose();
  assert.ok(FIREWORK_STYLE_OPTIONS.length >= 6);
});

test('Lighting & FX subgroups are unified without duplicate Atmos/Pyro or Moving Head groups', () => {
  const lightingSubgroups = new Set(
    CATALOG_ITEMS.filter((c) => c.category === 'Lighting & FX').map((c) => c.subGroup)
  );
  assert.equal(lightingSubgroups.has('Atmos & Pyro'), false);
  assert.equal(lightingSubgroups.has('Pyro & Atmos'), false);
  assert.equal(lightingSubgroups.has('Moving Heads'), false);
  assert.equal(lightingSubgroups.has('Pixel Bars'), false);
  assert.ok(lightingSubgroups.has('Fireworks & Pyro'));
  assert.ok(lightingSubgroups.has('Atmos & Haze'));
});

test('catalog browser search finds fireworks across English and Arabic aliases, plus Essentials, Recent, and Category counts', () => {
  const counts = computeCategoryCounts(CATALOG_ITEMS);
  const sumCats =
    counts['Stage & LED'] +
    counts.Rigging +
    counts['Pro Audio'] +
    counts['Pro Lasers'] +
    counts['Lighting & FX'] +
    counts['Control Hubs'] +
    counts['Crowd & Barriers'];
  assert.equal(sumCats, counts.All);
  assert.equal(counts.All, CATALOG_ITEMS.length);

  // Typing "fireworks" finds all 4 firework launchers even when a different category was previously active
  const fwResults = filterCatalogItems({
    activeCategory: 'Stage & LED',
    activeSubGroup: 'All',
    searchQuery: 'fireworks',
  });
  const fwTypes = new Set(fwResults.map((r) => r.type));
  assert.ok(fwTypes.has('pyro_mortar_rack'));
  assert.ok(fwTypes.has('pyro_mine_box'));
  assert.ok(fwTypes.has('pyro_fan_rack'));
  assert.ok(fwTypes.has('pyro_truss_pod'));

  // Arabic alias search works
  const arResults = filterCatalogItems({
    activeCategory: 'All',
    activeSubGroup: 'All',
    searchQuery: 'ألعاب نارية',
  });
  assert.ok(arResults.some((r) => r.type === 'pyro_mortar_rack'));

  // Essentials & Recent filtering work cleanly
  const essentials = filterCatalogItems({
    activeCategory: 'All',
    activeSubGroup: 'All',
    searchQuery: '',
    quickFilter: 'essentials',
  });
  assert.ok(essentials.length >= 12);
  assert.ok(essentials.some((e) => e.type === 'pyro_mortar_rack'));

  let recent = pushRecentGearType([], 'pyro_fan_rack');
  recent = pushRecentGearType(recent, 'kvant_spectrum');
  recent = pushRecentGearType(recent, 'pyro_fan_rack');
  assert.deepEqual(recent, ['pyro_fan_rack', 'kvant_spectrum']);

  const recentFiltered = filterCatalogItems({
    activeCategory: 'All',
    activeSubGroup: 'All',
    searchQuery: '',
    quickFilter: 'recent',
    recentTypes: recent,
  });
  assert.deepEqual(
    recentFiltered.map((r) => r.type),
    ['pyro_fan_rack', 'kvant_spectrum']
  );
});

test('computeBackstageMortarPositions places 2 safe non-colliding mortar racks behind stage within grid bounds', () => {
  const stageBlocks: VoxelBlock[] = [
    { id: 's1', type: 'stage_block', gx: 0, gy: 0, gz: -4, rotY: 0 },
    { id: 'l1', type: 'led_wall', gx: 0, gy: 1, gz: -5, rotY: 0 },
  ];
  const [left, right] = computeBackstageMortarPositions(stageBlocks);
  assert.ok(left.gx < 0 && right.gx > 0);
  assert.ok(left.gz <= -6 && right.gz <= -6);
  assert.ok(Math.abs(left.gx) <= GRID_HALF_EXTENT && Math.abs(left.gz) <= GRID_HALF_EXTENT);
  assert.ok(Math.abs(right.gx) <= GRID_HALF_EXTENT && Math.abs(right.gz) <= GRID_HALF_EXTENT);
});

test('festival outdoor presets include physical firework launchers and FX pyro tab counts them', () => {
  const mega = instantiateStageTemplate('festival_mega_rig').blocks;
  const outdoor = instantiateStageTemplate('outdoor_concert_roof').blocks;
  assert.ok(countFireworkLaunchers(mega) >= 2);
  assert.ok(countFireworkLaunchers(outdoor) >= 2);
  assert.ok(filterBlocksByFxTab(mega, 'pyro').length >= 4);
});
