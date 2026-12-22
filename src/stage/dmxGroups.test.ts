import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_DMX_GROUP_DEFS,
  MAX_DMX_GROUPS,
  buildGroupAssignmentPatch,
  buildReassignRemovedGroupPatch,
  countMembersPerDmxGroup,
  createNextDmxGroup,
  ensureDmxGroupsActiveMap,
  recolorDmxGroup,
  removeDmxGroup,
  renameDmxGroup,
  resolveBlockDmxGroup,
  resolveDmxGroupDefs,
} from './dmxGroups';
import type { VoxelBlock } from '../types/stage';

const sampleBlock = (id: string, type: VoxelBlock['type'], dmxGroup?: string): VoxelBlock => ({
  id,
  type,
  gx: 0,
  gy: 0,
  gz: 0,
  rotY: 0,
  ...(dmxGroup
    ? {
        calibration: {
          dmxGroup,
          panOffset: 0,
          tiltOffset: 0,
          beamThickness: 1,
          scanSafetyMinTilt: -0.45,
          scanSafetyMaxPan: 1,
          ledBrightness: 1,
          ivlCurtainTilt: 0,
        },
      }
    : {}),
});

test('resolveDmxGroupDefs falls back to 4 starter groups and preserves custom groups', () => {
  const fallback = resolveDmxGroupDefs(undefined);
  assert.equal(fallback.length, 4);
  assert.equal(fallback[0].id, 'A');

  const custom = resolveDmxGroupDefs({
    dmxGroupDefs: [
      { id: 'A', label: 'Main Lasers', color: '#ff0000' },
      { id: 'X', label: 'Roof Wash', color: '#00ffaa' },
    ],
  });
  assert.equal(custom.length, 2);
  assert.equal(custom[1].label, 'Roof Wash');
});

test('createNextDmxGroup grows up to MAX_DMX_GROUPS with unique IDs and distinct colors', () => {
  let defs = [...DEFAULT_DMX_GROUP_DEFS];
  for (let i = defs.length; i < MAX_DMX_GROUPS; i++) {
    const res = createNextDmxGroup(defs);
    assert.ok(res);
    assert.equal(defs.some((g) => g.id === res.created.id), false);
    defs = res.defs;
  }
  assert.equal(defs.length, MAX_DMX_GROUPS);
  assert.equal(createNextDmxGroup(defs), null);
});

test('removeDmxGroup enforces minimum 1 group and reassigns orphaned blocks safely', () => {
  const single = [{ id: 'A', label: 'Only', color: '#0284c7' }];
  assert.equal(removeDmxGroup(single, 'A', { A: true }), null);

  const defs = resolveDmxGroupDefs(undefined);
  const removed = removeDmxGroup(defs, 'B', { A: true, B: false, C: true, D: true });
  assert.ok(removed);
  assert.equal(removed.defs.length, 3);
  assert.equal(removed.fallbackId, 'A');
  assert.equal('B' in removed.dmxGroups, false);

  const blocks = [
    sampleBlock('b1', 'beam_mover', 'B'),
    sampleBlock('b2', 'kvant_spectrum', 'A'),
  ];
  const reassign = buildReassignRemovedGroupPatch(blocks, 'B', removed.fallbackId);
  assert.deepEqual(reassign, { b1: { dmxGroup: 'A' } });
});

test('rename, recolor, membership counts, and batch assignment work cleanly', () => {
  let defs = resolveDmxGroupDefs(undefined);
  defs = renameDmxGroup(defs, 'A', 'Lasers Front');
  defs = recolorDmxGroup(defs, 'A', '#e11d48');
  assert.equal(defs[0].label, 'Lasers Front');
  assert.equal(defs[0].color, '#e11d48');

  const created = createNextDmxGroup(defs, 'Pyro Show');
  assert.ok(created);
  defs = created.defs;
  const active = ensureDmxGroupsActiveMap(defs, { A: true });
  assert.equal(active[created.created.id], true);

  const blocks = [
    sampleBlock('l1', 'kvant_spectrum', 'A'),
    sampleBlock('p1', 'flame_jet', created.created.id),
    sampleBlock('p2', 'beam_mover', 'MISSING'),
  ];
  assert.equal(resolveBlockDmxGroup(blocks[2], defs), 'A');

  const counts = countMembersPerDmxGroup(blocks, defs);
  assert.equal(counts.A, 2);
  assert.equal(counts[created.created.id], 1);

  const patch = buildGroupAssignmentPatch(['l1', 'p2'], created.created.id);
  assert.deepEqual(patch, {
    l1: { dmxGroup: created.created.id },
    p2: { dmxGroup: created.created.id },
  });
});
