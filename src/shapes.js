// Every shape is a Float32Array of (x, y, z, w) per point. What w means depends on the shape,
// and the vertex shader in main.js reads it: time in the recording, head index, blink group.

export const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];
export const R_PEAKS = [0.3, 1.08, 1.92, 2.79, 3.65, 4.47, 5.23, 6.01, 6.81, 7.63, 8.41, 9.17];
// The ten second recording ends in a movement artefact, so the last 0.6 s is left out.
export const SECONDS = 9.4;
export const LAYERS = 32;
export const HEADS = 32;
export const LAYER_GAP = 1.6;
export const GLOBE_R = 3.4;
export const CITIES = {
  Heraklion: [25.14, 35.34],
  Manchester: [-2.24, 53.48],
  Wuhan: [114.31, 30.59],
};

const RATE = 250;
const COLUMNS = 15;
const LOOP_SCALE = 1.9;

// Directions the 12 leads look from (Dower), as x left, y down, z back.
const I = [0.632, -0.235, 0.059];
const II = [0.235, 1.066, -0.132];
const combine = (a, b) => I.map((v, k) => a * v + b * II[k]);
const LEAD_VECTORS = [
  I, II, combine(-1, 1), combine(-0.5, -0.5), combine(1, -0.5), combine(-0.5, 1),
  [-0.515, 0.157, -0.917], [0.044, 0.164, -1.387], [0.882, 0.098, -1.277],
  [1.213, 0.127, -0.601], [1.125, 0.127, -0.086], [0.831, 0.076, 0.23],
];
export const LEAD_ENDS = LEAD_VECTORS.map(([x, y, z]) => {
  const k = 3.4 / Math.hypot(x, y, z);
  return [x * k, -y * k, -z * k];
});

const rand = Math.random;
const gauss = () => (rand() + rand() + rand() + rand() - 2) * 0.87;
const pick = (n) => Math.floor(rand() * n);

export const sphere = (lon, lat, r = GLOBE_R) => {
  const a = (lon * Math.PI) / 180;
  const b = (lat * Math.PI) / 180;
  return [r * Math.cos(b) * Math.sin(a), r * Math.sin(b), r * Math.cos(b) * Math.cos(a)];
};

const fill = (n, point) => {
  const out = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) out.set(point(i / n, i), i * 4);
  return out;
};

const byW = (a, b) => a[3] - b[3];

// Spread n points evenly along polylines, so steep strokes stay as solid as flat ones.
function alongLines(n, lines, jitter) {
  const segments = [];
  let total = 0;
  for (const line of lines)
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      total += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      segments.push([total, a, b]);
    }
  const points = [];
  let s = 0;
  for (let i = 0; i < n; i++) {
    const at = ((i + 0.5) / n) * total;
    while (segments[s][0] < at) s++;
    const [, a, b] = segments[s];
    const u = rand();
    points.push([0, 1, 2, 3].map((k) => a[k] + (b[k] - a[k]) * u + (k < 3 ? gauss() * jitter[k] : 0)));
  }
  // Sorting by time makes a point on the paper turn into the same moment on the loop.
  return points.sort(byW);
}

// A strip of one lead. z carries the voltage, so the shader can lift the trace off the page.
const strip = (ecg, lead, t0, t1, x0, y0, mm) => {
  const line = [];
  for (let s = Math.round(t0 * RATE); s < Math.round(t1 * RATE); s++) {
    const mv = ecg[s * COLUMNS + lead] / 1000;
    line.push([x0 + (s / RATE - t0) * 25 * mm, y0 + mv * 10 * mm, mv, s / RATE]);
  }
  return line;
};

// Standard printout layouts at true proportions: 25 mm per second, 10 mm per millivolt.
export function paper(n, ecg, width, portrait) {
  const [cols, rows, gap, top] = portrait ? [2, 6, 1, 0.9] : [4, 3, 1.24, 0.15];
  const span = SECONDS / 4;
  const mm = width / (cols * span * 25);
  const lines = [];
  const labels = [];
  LEADS.forEach((_, lead) => {
    const col = Math.floor(lead / rows);
    const [x, y, t] = [-width / 2 + (col * width) / cols, top - (lead % rows) * gap, col * span];
    lines.push(strip(ecg, lead, t, t + span, x, y, mm));
    labels.push([x + 0.05, y + 0.42, 0]);
  });
  if (!portrait) lines.push(strip(ecg, 1, 0, SECONDS, -width / 2, top - rows * gap, mm));
  const points = alongLines(n, lines, [0.006, 0.006, 0]);
  return { data: fill(n, (_, i) => points[i]), labels, mm };
}

export function rhythm(n, ecg, width, portrait) {
  const seconds = portrait ? 2.5 : 5;
  const mm = width / (seconds * 25);
  const points = alongLines(n, [strip(ecg, 1, 0, seconds, -width / 2, portrait ? -1.7 : -3, mm)], [0.012, 0.012, 0]);
  return { data: fill(n, (_, i) => points[i]), mm };
}

// The heart vector itself: every beat drawn on top of each other, plus the 12 viewing axes.
export function loop(n, ecg) {
  const line = [];
  for (let s = 0; s < SECONDS * RATE; s++) {
    const [x, y, z] = [12, 13, 14].map((c) => (ecg[s * COLUMNS + c] / 1000) * LOOP_SCALE);
    line.push([x, -y, -z, s / RATE]);
  }
  const traced = Math.floor(n * 0.9);
  const points = alongLines(traced, [line], [0.02, 0.02, 0.02]);
  return fill(n, (_, i) => {
    if (i < traced) return points[i];
    const u = rand();
    return [...LEAD_ENDS[i % 12].map((v) => v * u), -1];
  });
}

export const headPosition = (layer, head) => {
  const a = (head / HEADS) * Math.PI * 2 + layer * 0.05;
  return [Math.cos(a) * 3, Math.sin(a) * 3, -layer * LAYER_GAP];
};

// 32 layers as rings of 32 heads, with the residual stream running down the middle.
export function heads(n) {
  return fill(n, (u, i) => {
    if (u > 0.95) {
      const a = rand() * Math.PI * 2;
      const r = 0.12 + rand() * 0.2;
      return [Math.cos(a) * r, Math.sin(a) * r, -rand() * (LAYERS - 1) * LAYER_GAP, -1];
    }
    const index = i % (LAYERS * HEADS);
    const [x, y, z] = headPosition(Math.floor(index / HEADS), index % HEADS);
    return [x + gauss() * 0.13, y + gauss() * 0.13, z + gauss() * 0.13, index];
  });
}

export function racks(n) {
  const [perSide, pitch, wide, tall, deep] = [15, 2.7, 2.3, 5.2, 2];
  return fill(n, (u) => {
    const side = rand() < 0.5 ? -1 : 1;
    const front = 4 - pick(perSide) * pitch;
    const x = side * 2.3;
    if (u < 0.34) {
      // Cabinet edges: one axis runs free, the other two snap to a corner.
      const c = [rand(), rand(), rand()].map(Math.round);
      c[pick(3)] = rand();
      return [x + side * c[0] * deep, (c[1] - 0.5) * tall, front - c[2] * wide, -1];
    }
    if (u < 0.44) return [(rand() - 0.5) * 4.6, -tall / 2, 5 - Math.round(rand() * 60) * 0.7, -1];
    const row = pick(20);
    const col = pick(26);
    return [x, ((row + 0.5) / 20 - 0.5) * tall * 0.94, front - ((col + 1) / 27) * wide, ((row * 31 + col * 17 + Math.abs(front * 7)) % 97) / 97];
  });
}

export function globe(n, land) {
  const cities = Object.values(CITIES).map(([lon, lat]) => sphere(lon, lat, 1));
  const routes = [[0, 1], [0, 2], [1, 2]].map(([a, b]) => {
    const angle = Math.acos(cities[a].reduce((sum, v, k) => sum + v * cities[b][k], 0));
    return { a: cities[a], b: cities[b], angle };
  });
  return fill(n, (u, i) => {
    if (u < 0.74) {
      const k = (i % (land.length / 2)) * 2;
      const j = 0.18;
      return [...sphere(land[k] / 100 + gauss() * j, land[k + 1] / 100 + gauss() * j), 0];
    }
    if (u < 0.77) {
      const c = cities[i % 3];
      const out = GLOBE_R * (1 + rand() ** 4 * 0.22);
      return [...c.map((v) => v * out + gauss() * 0.05), 5];
    }
    if (u < 0.88) {
      // Meridians and parallels every 30 degrees keep the ocean readable.
      const [lon, lat] = [rand() * 360, Math.asin(rand() * 2 - 1) * 57.3];
      return [...(i % 2 ? sphere(Math.round(lon / 30) * 30, lat) : sphere(lon, Math.round(lat / 30) * 30)), -1];
    }
    const k = i % 3;
    const { a, b, angle } = routes[k];
    const t = rand() * 0.999;
    const h = (GLOBE_R * (1 + 0.32 * angle * Math.sin(Math.PI * t))) / Math.sin(angle);
    const [p, q] = [Math.sin((1 - t) * angle) * h, Math.sin(t * angle) * h];
    return [...a.map((v, m) => v * p + b[m] * q + gauss() * 0.012), 1 + k + t];
  });
}

const PAWN = [
  [0, 1.15], [0.28, 1.15], [0.34, 1.0], [0.44, 0.92], [0.5, 0.74], [0.8, 0.56], [1.3, 0.42],
  [1.95, 0.34], [2.25, 0.36], [2.32, 0.64], [2.42, 0.66], [2.5, 0.38], [2.62, 0.42],
  [2.85, 0.6], [3.12, 0.66], [3.4, 0.58], [3.62, 0.36], [3.74, 0],
];

export function pawn(n) {
  return fill(n, (u) => {
    if (u < 0.4) {
      // Dark squares only, on an 8 by 8 board.
      const row = pick(8);
      const col = pick(4) * 2 + (row % 2);
      return [(col + rand() - 4) * 1.15, -2.3, (row + rand() - 4) * 1.15, 0];
    }
    let s;
    do s = 1 + pick(PAWN.length - 1);
    while (rand() > 0.25 + Math.hypot(PAWN[s][0] - PAWN[s - 1][0], PAWN[s][1] - PAWN[s - 1][1]));
    const [[y0, r0], [y1, r1]] = [PAWN[s - 1], PAWN[s]];
    const t = rand();
    const r = r0 + (r1 - r0) * t;
    const a = rand() * Math.PI * 2;
    // The pawn stands on a dark square one step from the last rank.
    return [Math.cos(a) * r - 0.575, y0 + (y1 - y0) * t - 2.3, Math.sin(a) * r - 2.875, 1];
  });
}
