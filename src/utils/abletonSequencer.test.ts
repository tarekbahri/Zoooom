import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAutomationLinePoints,
  buildMiniClipEvents,
  clampLoopBrace,
  parseTimecodeShowJson,
  type TimelineCue,
} from './timecodeEngine';

test('clampLoopBrace constrains bounds and maintains minimum span', () => {
  assert.deepEqual(clampLoopBrace(-5, 999, 60), { startSec: 0, endSec: 60 });
  assert.deepEqual(clampLoopBrace(12, 12.1, 60, 1), { startSec: 12, endSec: 13 });
  assert.deepEqual(clampLoopBrace(20, 8, 60, 0.5), { startSec: 8, endSec: 20 });
});

test('buildMiniClipEvents produces deterministic bounded pattern preview bars', () => {
  const cue: Pick<TimelineCue, 'id' | 'action' | 'durationSec' | 'fadeSec' | 'track'> = {
    id: 'cue-laser-1',
    action: 'strobe_on',
    durationSec: 4,
    fadeSec: 0.2,
    track: 'lasers',
  };
  const a = buildMiniClipEvents(cue, 128);
  const b = buildMiniClipEvents(cue, 128);
  assert.deepEqual(a, b);
  assert.ok(a.length >= 2 && a.length <= 12);
  for (const ev of a) {
    assert.ok(ev.xPct >= 0 && ev.xPct <= 100);
    assert.ok(ev.wPct > 0);
    assert.ok(ev.yPct >= 0 && ev.yPct <= 100);
  }
});

test('buildAutomationLinePoints generates valid SVG polyline coordinates', () => {
  const cues: TimelineCue[] = [
    {
      id: 'c1',
      timeSec: 4,
      durationSec: 4,
      track: 'master',
      action: 'console_patch',
      label: 'Drop',
      color: '#00E5FF',
      consolePatch: { masterDimmer: 1 },
    },
    {
      id: 'c2',
      timeSec: 12,
      durationSec: 2,
      track: 'master',
      action: 'blackout',
      label: 'Out',
      color: '#f43f5e',
    },
  ];
  const pts = buildAutomationLinePoints(cues, 32);
  assert.ok(pts.startsWith('0,72 '));
  assert.ok(pts.endsWith(' 100,72'));
  assert.ok(pts.split(' ').length >= 5);
});

test('parseTimecodeShowJson preserves valid loopStartSec and loopEndSec', () => {
  const raw = JSON.stringify({
    v: 1,
    name: 'Ableton Arrangement',
    bpm: 128,
    durationSec: 64,
    loopStartSec: 8,
    loopEndSec: 24,
    cues: [],
  });
  const parsed = parseTimecodeShowJson(raw);
  assert.ok(parsed);
  assert.equal(parsed.loopStartSec, 8);
  assert.equal(parsed.loopEndSec, 24);
});
