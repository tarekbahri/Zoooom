import test from 'node:test';
import assert from 'node:assert/strict';
import type { VoxelBlock } from '../types/stage';
import {
  buildPrintableStagePlotHtml,
  buildStagePlotReport,
  recommendPowerDistro,
} from './stagePlotReport';

test('recommendPowerDistro scales across touring breaker sizes', () => {
  assert.match(recommendPowerDistro(0).label, /16A/);
  assert.match(recommendPowerDistro(2000).label, /16A/);
  assert.match(recommendPowerDistro(12000).label, /32A.*3-Phase/);
  assert.match(recommendPowerDistro(30000).label, /63A.*3-Phase/);
  assert.match(recommendPowerDistro(60000).label, /125A.*3-Phase/);
  assert.match(recommendPowerDistro(150000).label, /400A/);
});

test('buildStagePlotReport includes powerDistro and printable HTML escapes rider meta', () => {
  const blocks: VoxelBlock[] = [
    { id: '1', type: 'beam_mover', gx: -2, gy: 5, gz: -2, rotX: 0, rotY: 0, rotZ: 0 },
    { id: '2', type: 'ayrton_cobra_laser', gx: 2, gy: 5, gz: -2, rotX: 0, rotY: 0, rotZ: 0 },
    { id: '3', type: 'line_array', gx: -6, gy: 4, gz: 0, rotX: 0, rotY: 0, rotZ: 0 },
  ];
  const report = buildStagePlotReport({
    blocks,
    projectName: 'Arena Show',
    djName: 'DJ Apex',
  });
  assert.ok(report.powerDistro.generatorKva >= 5);
  const html = buildPrintableStagePlotHtml(report, blocks, {
    venueName: 'Grand Hall <Main>',
    clientName: 'Promo & Events',
    eventDate: '2026-12-31',
    crewNotes: 'Rig points rated >= 1000kg <script>alert(1)</script>',
  });
  assert.match(html, /Grand Hall &lt;Main&gt;/);
  assert.match(html, /Promo &amp; Events/);
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /Recommended Power Distribution/);
});
