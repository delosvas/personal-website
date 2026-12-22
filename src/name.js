import { R_PEAKS, SECONDS } from './shapes.js';

// The name moves on every fourth heartbeat, so it follows the recording but has time to settle.
const STARTS = [R_PEAKS[0], R_PEAKS[4], R_PEAKS[8]];
const SPREAD = 1.2; // seconds a move takes to reach its last letter
const PEAK = 0.399;
const ROOM = 240; // how much the letters may widen in total before the name leaves the page

// at: when a letter joins in, from 0 to 1, given its place u in the name. reach: how far it stretches.
const MOVES = [
  { reach: 66, at: (u) => u },
  { reach: 48, at: (u) => Math.abs(u - 0.5) * 2 },
  { reach: 85, at: (u) => (u * 16 * 7 % 17) / 16 },
  { reach: 58, at: (u) => 1 - u },
  { reach: 52, at: (u) => 1 - Math.abs(u - 0.5) * 2 },
];

// Ease into a stretch, shrink a little past rest, settle. The divisor brings the peak to 1.
const spring = (t) => (t <= 0 ? 0 : (Math.exp(-1.7 * t) * Math.sin(2.83 * t) * (1 - Math.exp(-5 * t))) / PEAK);

/** How much wider than normal each of n letters is, in percentage points. */
export function stretch(time, n) {
  const out = Array(n).fill(0);
  const latest = Math.floor(time / SECONDS) * STARTS.length + STARTS.findLastIndex((s) => s <= time % SECONDS);
  // The previous move is still settling when the next one starts.
  for (const m of [latest - 1, latest]) {
    if (m < 0) continue;
    const start = Math.floor(m / STARTS.length) * SECONDS + STARTS[m % STARTS.length];
    const { reach, at } = MOVES[m % MOVES.length];
    for (let k = 0; k < n; k++) out[k] += reach * spring(time - start - at(k / (n - 1)) * SPREAD);
  }
  const wide = out.reduce((sum, v) => sum + Math.max(v, 0), 0);
  return out.map((v) => v * Math.min(1, ROOM / wide || 1));
}
