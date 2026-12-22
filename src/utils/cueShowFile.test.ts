import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmptyCueSlots } from '../stage/calibration';
import {
  clampCueFadeSec,
  getNextOccupiedCueIndex,
  normalizeCueName,
  parseCueShowFile,
  reorderCueList,
  serializeCueShowFile,
} from './cueShowFile';

test('clampCueFadeSec clamps to 0..10 and rounds to 0.1s', () => {
  assert.equal(clampCueFadeSec(-2), 0);
  assert.equal(clampCueFadeSec(25), 10);
  assert.equal(clampCueFadeSec(1.76), 1.8);
  assert.equal(clampCueFadeSec(undefined, 2), 2);
});

test('normalizeCueName trims and falls back to Cue N', () => {
  assert.equal(normalizeCueName('  Main Drop  ', 2), 'Main Drop');
  assert.equal(normalizeCueName('   ', 4), 'Cue 4');
});

test('reorderCueList moves cue and re-indexes sequentially', () => {
  const cues = createEmptyCueSlots();
  cues[0].name = 'Intro Wash';
  cues[0].occupied = true;
  cues[1].name = 'Main Drop';
  cues[1].occupied = true;
  cues[2].name = 'Strobe Blast';
  cues[2].occupied = true;

  const moved = reorderCueList(cues, 2, 0);
  assert.equal(moved[0].name, 'Strobe Blast');
  assert.equal(moved[0].id, 1);
  assert.equal(moved[1].name, 'Intro Wash');
  assert.equal(moved[1].id, 2);
  assert.equal(moved[2].name, 'Main Drop');
  assert.equal(moved[2].id, 3);
});

test('getNextOccupiedCueIndex wraps across occupied cues only', () => {
  const cues = createEmptyCueSlots();
  cues[1].occupied = true; // id 2
  cues[4].occupied = true; // id 5
  assert.equal(getNextOccupiedCueIndex(cues, null, 1), 1);
  assert.equal(getNextOccupiedCueIndex(cues, 2, 1), 4);
  assert.equal(getNextOccupiedCueIndex(cues, 5, 1), 1);
  assert.equal(getNextOccupiedCueIndex(cues, 2, -1), 4);
});

test('serializeCueShowFile and parseCueShowFile round-trip safely including >8 cues', () => {
  const cues = createEmptyCueSlots();
  cues[0].occupied = true;
  cues[0].name = 'Cue 1: Intro Wash';
  cues[0].fadeSec = 3.5;
  cues.push({ ...cues[0], id: 9, name: 'Encore Finale', fadeSec: 0.5 });

  const json = serializeCueShowFile({
    projectName: 'Festival Tour 2026',
    defaultFadeSec: 2,
    cues,
  });
  const parsed = parseCueShowFile(json);
  assert.equal(parsed.ok, true);
  if (!parsed.ok) return;
  assert.equal(parsed.projectName, 'Festival Tour 2026');
  assert.equal(parsed.defaultFadeSec, 2);
  assert.equal(parsed.cues.length, 9);
  assert.equal(parsed.cues[0].fadeSec, 3.5);
  assert.equal(parsed.cues[8].name, 'Encore Finale');
  assert.equal(parsed.occupiedCount, 2);
});

test('parseCueShowFile rejects malformed JSON gracefully', () => {
  const bad = parseCueShowFile('{not json');
  assert.equal(bad.ok, false);
});
