import assert from 'node:assert/strict';
import { test } from 'node:test';
import { stretch } from './name.js';

test('the name never jumps, never outgrows the page, and stays in the range of the font', () => {
  let before = stretch(0, 17);
  for (let t = 0; t < 60; t += 1 / 60) {
    const now = stretch(t, 17);
    assert.ok(now.reduce((s, v) => s + Math.max(v, 0), 0) <= 240.01);
    now.forEach((v, k) => {
      assert.ok(v > -38 && v < 62 + 38, `letter ${k} at ${t}: ${v}`);
      assert.ok(Math.abs(v - before[k]) < 8, `letter ${k} jumps at ${t}: ${before[k]} to ${v}`);
    });
    before = now;
  }
});
