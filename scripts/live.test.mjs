// Run: node --test scripts/live.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
const { motionLevel, sittingShare } = await import('../assets/js/live.js');
const curve = JSON.parse(readFileSync(new URL('../assets/data/motion.json', import.meta.url)));

test('a still phone reads zero motion, at any tilt', () => {
  assert.equal(motionLevel(Array(50).fill({ force: 1 })), 0);
});

test('a steady swing reads its own deviation', () => {
  const swing = Array.from({ length: 1000 }, (_, i) => ({ force: 1 + 0.3 * Math.sin(i / 1000 * Math.PI * 20) }));
  assert.ok(Math.abs(motionLevel(swing) - 0.3 / Math.SQRT2) < 1e-6);
});

test('shares match the measured points and hold at both ends', () => {
  curve.level.forEach((level, i) => assert.ok(Math.abs(sittingShare(level, curve) - curve.sitting[i]) < 1e-9));
  assert.equal(sittingShare(0, curve), curve.sitting[0]);
  assert.equal(sittingShare(9, curve), curve.sitting.at(-1));
});

test('walking looks less like sitting than holding still does', () => {
  assert.ok(sittingShare(0.3, curve) < 0.25 && sittingShare(0.002, curve) > 0.6);
});
