import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as shapes from './shapes.js';

const read = (name) => {
  const { buffer, byteOffset, byteLength } = readFileSync(new URL(`../public/${name}`, import.meta.url));
  return new Int16Array(buffer.slice(byteOffset, byteOffset + byteLength));
};
const ecg = read('ecg.bin');
const land = read('land.bin');
const N = 5000;

test('the recording obeys Einthoven: lead III = II - I', () => {
  assert.equal(ecg.length, 2500 * 15);
  for (let s = 0; s < 2500; s++) assert.ok(Math.abs(ecg[s * 15 + 2] - (ecg[s * 15 + 1] - ecg[s * 15])) <= 5);
});

test('every shape gives exactly N finite points of sane size', () => {
  const all = {
    paper: shapes.paper(N, ecg, 16, false).data,
    paperPortrait: shapes.paper(N, ecg, 4.4, true).data,
    rhythm: shapes.rhythm(N, ecg, 17, false).data,
    loop: shapes.loop(N, ecg),
    heads: shapes.heads(N),
    racks: shapes.racks(N),
    globe: shapes.globe(N, land),
    pawn: shapes.pawn(N),
  };
  for (const [name, data] of Object.entries(all)) {
    assert.equal(data.length, N * 4, name);
    for (let i = 0; i < N; i++)
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(data[i * 4 + k]) < 60, `${name} point ${i}`);
  }
});

test('all 1,024 heads are present', () => {
  const data = shapes.heads(N);
  const seen = new Set();
  for (let i = 0; i < N; i++) if (data[i * 4 + 3] >= 0) seen.add(data[i * 4 + 3]);
  assert.equal(seen.size, 1024);
});
