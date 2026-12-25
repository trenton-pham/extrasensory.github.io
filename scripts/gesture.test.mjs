// Run: node --test scripts/gesture.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gestureReader } from '../assets/js/gesture.js';

const SLIDE = 900;

/** Plays events against a deck of one-screen panels and counts the slides. */
function slides(events) {
  const reader = gestureReader();
  let free = -Infinity, count = 0;
  for (const [time, delta] of events) {
    const fresh = reader.read(time, delta);
    if (time < free) { reader.spend(time); continue; }
    if (fresh) { count += 1; free = time + SLIDE; reader.spend(time); }
  }
  return count;
}

const flick = (start, peak = 90, decay = 325) => {
  const rise = Array.from({ length: 6 }, (_, i) => [start + i * 8, Math.round(peak * (i + 1) / 6)]);
  const tail = Array.from({ length: 220 }, (_, i) => [start + 48 + i * 8, Math.round(peak * Math.exp(-i * 8 / decay))]).filter(([, d]) => d > 0);
  return [...rise, ...tail];
};

test('one mouse-wheel click moves once', () => assert.equal(slides([[0, 100]]), 1));
test('spaced wheel clicks move once each', () => assert.equal(slides([[0, 100], [1200, 100], [2400, 100]]), 3));
test('a burst of wheel clicks moves once', () => assert.equal(slides([0, 40, 80, 120, 160].map(t => [t, 100])), 1));
test('a flick with a long tail moves once', () => assert.equal(slides(flick(0)), 1));
test('a hard flick with slow decay moves once', () => assert.equal(slides(flick(0, 400, 500)), 1));
test('a second flick during the tail moves again', () => {
  const first = flick(0).filter(([t]) => t < 1000);
  assert.equal(slides([...first, ...flick(1008)]), 2);
});
test('a reversed flick moves back at once after the slide', () => {
  const first = flick(0).filter(([t]) => t < 1000);
  assert.equal(slides([...first, ...flick(1008).map(([t, d]) => [t, -d])]), 2);
});
test('a slow drag starts within a few events', () => {
  const reader = gestureReader();
  const at = Array.from({ length: 20 }, (_, i) => i).findIndex(i => reader.read(i * 16, 2));
  assert.ok(at >= 0 && at <= 4, `fired at event ${at}`);
});
test('steady rolling keeps moving, one section at a time', () => {
  const events = Array.from({ length: 100 }, (_, i) => [i * 40, 100]);
  assert.equal(slides(events), 4);
});
test('momentum that reaches the end of a write-up does not carry on', () => {
  const reader = gestureReader();
  let moved = false;
  for (const [time, delta] of flick(0, 200)) {
    const fresh = reader.read(time, delta);
    if (time < 200) reader.spend(time);
    else moved ||= fresh;
  }
  assert.equal(moved, false);
});

/** Merges every `size` events into one, as a busy browser does. */
const merge = (events, size, from) => {
  const calm = events.filter(([t]) => t < from), busy = events.filter(([t]) => t >= from), merged = [];
  for (let i = 0; i < busy.length; i += size) {
    const group = busy.slice(i, i + size);
    merged.push([group.at(-1)[0], group.reduce((sum, [, d]) => sum + d, 0)]);
  }
  return [...calm, ...merged];
};
test('merged momentum after a slide does not move again', () => {
  for (const size of [2, 3, 4, 8]) for (const from of [200, 910, 960]) for (const decay of [325, 500]) {
    assert.equal(slides(merge(flick(0, 200, decay), size, from)), 1, `merge ${size} from ${from}, decay ${decay}`);
  }
});
test('a gentle steady drag counts as steady, and fading momentum does not', () => {
  const drag = gestureReader();
  drag.read(0, 3);
  drag.spend(0);
  for (let t = 16; t <= 480; t += 16) drag.read(t, 3);
  assert.equal(drag.steady(), true);
  const fading = gestureReader();
  for (const [time, delta] of flick(0, 120).filter(([, d]) => d > 1)) {
    fading.read(time, delta);
    if (time === 48) fading.spend(time);
    if (time > 48) assert.equal(fading.steady(), false, `steady at ${time}`);
  }
});
