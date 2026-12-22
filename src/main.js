import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/familjen-grotesk/wght.css';
import './style.css';
import * as THREE from 'three';
import * as shapes from './shapes.js';
import { gridFragment, gridVertex, pointsFragment, pointsVertex } from './shaders.js';

const { lerp, clamp, smoothstep } = THREE.MathUtils;
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

const PAPER = { bg: rgb('#f7dcd6'), ink: rgb('#1c1730'), hot: rgb('#c4122f'), fg: rgb('#1c1730'), opaque: 1 };
const ARTERY = { bg: rgb('#6e0b22'), ink: rgb('#ff9d8a'), hot: rgb('#ffd23f'), fg: rgb('#ffe9e3'), opaque: 0.6 };
const VIOLET = { bg: rgb('#35104f'), ink: rgb('#b79cff'), hot: rgb('#ffd23f'), fg: rgb('#f3ebff'), opaque: 0.6 };
const VEIN = { bg: rgb('#17205c'), ink: rgb('#8fb0ff'), hot: rgb('#ffd23f'), fg: rgb('#e9efff'), opaque: 0.6 };

const orbit = (angle, height, radius) => [Math.sin(angle) * radius, height, Math.cos(angle) * radius];

// One entry per <section>, in page order. p runs 0 to 1 through the section and a little past it.
// shift moves the picture off centre to leave room for the text.
// back is how much further the camera stands on narrow screens, which see less sideways.
const STOPS = [
  {
    shape: 0, look: PAPER, size: 0.034, mask: 0,
    camera: (p) => {
      const t = smoothstep(p, 0.12, 1);
      return { at: [-7 * t, -9 * t, 15.86 - 8 * t], to: [-1.5 * t, -1 * t, 0], shift: 0 };
    },
  },
  { shape: 1, look: ARTERY, size: 0.042, mask: 1, back: 1.6, camera: (p) => ({ at: orbit(-0.9 + p * 1.8, 7.5, 11.5), to: [0.2, -0.4, 0.3], shift: 1 }) },
  { shape: 1, look: ARTERY, size: 0.036, mask: 1, back: 1.7, camera: (p) => ({ at: orbit(0.9 - p * 0.9, 8.5 - p * 2, 6), to: [0.3, -0.4, 0.4], shift: 1 }) },
  {
    shape: 2, look: VIOLET, size: 0.05, mask: 1,
    camera: (p) => {
      const t = smoothstep(p, -0.1, 0.5);
      return { at: [9 * (1 - t), 4 * (1 - t) + 0.9, lerp(9, 0, t) - Math.max(p, 0) * 26], to: [0, 0, -16 - Math.max(p, 0) * 30], shift: 1 };
    },
  },
  { shape: 3, look: VEIN, size: 0.05, mask: 1, camera: (p) => ({ at: [0.5, 0.4, 13 - p * 26], to: [-0.3, -0.1, -14 - p * 26], shift: 1 }) },
  {
    shape: 4, look: VEIN, size: 0.05, mask: 1, back: 1.95,
    camera: (p) => ({ at: shapes.sphere(20 + p * 82, 30 - p * 6, 14.5), to: [0, 0, 0], shift: 1 }),
  },
  { shape: 5, look: PAPER, size: 0.04, mask: 1, back: 1.5, camera: (p) => ({ at: orbit(0.5 + p * 1.3, 4.4, 18), to: [0, -0.6, -0.8], shift: 1 }) },
  { shape: 6, look: PAPER, size: 0.04, mask: 0, camera: () => ({ at: [0, 0, 15.86], to: [0, 0, 0], shift: 0 }) },
];

const sections = [...document.querySelectorAll('main > section')];
const canvas = document.querySelector('canvas');
const pauseButton = document.querySelector('.pause');
const letters = [...document.querySelectorAll('h1 i')];

async function bin(name) {
  const response = await fetch(import.meta.env.BASE_URL + name);
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return new Int16Array(await response.arrayBuffer());
}

async function start() {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'high-performance' });
  const [ecg, land] = await Promise.all([bin('ecg.bin'), bin('land.bin')]);
  const count = Math.min(innerWidth, innerHeight) < 600 ? 32000 : 72000;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.05, 200);
  const blend = {
    transparent: true, depthTest: false, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  };

  const u = Object.fromEntries(
    Object.entries({
      uFrom: 0, uTo: 1, uMix: 0, uClock: 0, uTime: 0, uBeat: 0, uLift: 0, uDraw: 0, uHead: -9, uAspect: 1,
      uScale: 1, uSize: 0.03, uMaskAmount: 0, uPortrait: false, uOpaque: 1,
      uPointer: new THREE.Vector3(9, 9, 0), uInk: new THREE.Vector3(), uHot: new THREE.Vector3(),
    }).map(([k, value]) => [k, { value }]),
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('aRand', new THREE.BufferAttribute(Float32Array.from({ length: count }, Math.random), 1));
  geometry.setDrawRange(0, count);
  const points = new THREE.Points(geometry, new THREE.ShaderMaterial({ uniforms: u, vertexShader: pointsVertex, fragmentShader: pointsFragment, ...blend }));
  points.frustumCulled = false;

  const grid = { uMm: { value: 1 }, uAlpha: { value: 1 }, uOrigin: { value: new THREE.Vector2() } };
  const sheet = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.ShaderMaterial({ uniforms: grid, vertexShader: gridVertex, fragmentShader: gridFragment, side: THREE.DoubleSide, ...blend }),
  );
  sheet.renderOrder = -1;
  scene.add(sheet, points);

  const attribute = (data) => new THREE.BufferAttribute(data, 4);
  const built = [null, attribute(shapes.loop(count, ecg)), attribute(shapes.heads(count)), attribute(shapes.racks(count)), attribute(shapes.globe(count, land)), attribute(shapes.pawn(count)), null];

  const makeLabel = (html, className) => {
    const el = document.createElement('span');
    el.className = `label ${className}`;
    el.innerHTML = html;
    document.querySelector('.labels').append(el);
    return el;
  };
  const leadLabels = shapes.LEADS.map((name) => makeLabel(name, 'lead'));
  const cityLabels = Object.entries(shapes.CITIES).map(([name, [lon, lat]]) => ({ el: makeLabel(name, 'city'), at: new THREE.Vector3(...shapes.sphere(lon, lat, shapes.GLOBE_R * 1.03)) }));

  let vw, vh, portrait, sheets, spans;
  function resize() {
    vw = root.clientWidth;
    vh = canvas.clientHeight;
    portrait = vw / vh < 0.8;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(vw, vh, false);
    camera.aspect = u.uAspect.value = vw / vh;
    u.uPortrait.value = portrait;
    u.uScale.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const width = (10 * vw) / vh;
    const strip = shapes.rhythm(count, ecg, width, portrait);
    sheets = { 0: shapes.paper(count, ecg, width * 0.94, portrait), 6: strip };
    for (const k of [0, 6]) {
      if (built[k]?.count === count) built[k].copyArray(sheets[k].data).needsUpdate = true;
      else built[k] = attribute(sheets[k].data);
    }
    measure();
  }
  function measure() {
    spans = sections.map((s) => {
      const box = s.getBoundingClientRect();
      return { top: box.top + scrollY, height: box.height };
    });
  }

  // Which two stops are on screen, how far between them, and how far through each.
  function locate(y) {
    const centre = y + vh / 2;
    let i = spans.findLastIndex((s) => centre >= s.top);
    i = clamp(i, 0, STOPS.length - 1);
    const next = Math.min(i + 1, STOPS.length - 1);
    const end = spans[i].top + spans[i].height;
    let mix = next === i ? 0 : clamp((centre - end) / (spans[next].top - end), 0, 1);
    if (reduced.matches) mix = Math.round(mix);
    const through = (k) => (reduced.matches ? (k ? 0.5 : 0) : (k ? centre - spans[k].top : y) / spans[k].height);
    return { i, next, mix, p: through(i), q: through(next) };
  }

  // z is how hard the pointer pushes points aside. It fades once the pointer rests.
  const pointer = new THREE.Vector3();
  const sway = new THREE.Vector2();
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') pointer.set((e.clientX / vw) * 2 - 1, 1 - (e.clientY / vh) * 2, 1);
  });
  root.addEventListener('pointerleave', () => pointer.set(0, 0, 0));

  let paused = reduced.matches;
  const showPause = () => {
    pauseButton.textContent = paused ? 'Play motion' : 'Pause motion';
  };
  pauseButton.hidden = false;
  pauseButton.addEventListener('click', () => {
    paused = !paused;
    showPause();
  });
  showPause();

  const mixList = (a, b, t) => a.map((v, k) => lerp(v, b[k], t));
  const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
  const v = new THREE.Vector3();
  const target = new THREE.Vector3();
  const right = new THREE.Vector3();
  let time = paused ? 4 : 0;
  let last = performance.now();
  let y = scrollY;
  let headTimer = 0;
  let painted = '';

  function put(el, at, opacity, masked) {
    v.copy(at).project(camera);
    // Same fade as the points: nothing floats behind the text column.
    if (masked) opacity *= portrait ? smoothstep(v.y, -0.1, 0.1) : smoothstep(v.x, -0.18, 0);
    el.style.opacity = opacity;
    // Keep names inside narrow screens.
    const x = Math.min(((v.x + 1) / 2) * vw, vw - el.offsetWidth - 12);
    el.style.transform = `translate(${x}px, ${((1 - v.y) / 2) * vh}px)`;
  }

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (!paused) time += dt;
    y = reduced.matches ? scrollY : lerp(scrollY, y, Math.exp(-dt * 9));

    const { i, next, mix, p, q } = locate(y);
    const [A, B] = [STOPS[i], STOPS[next]];
    const ease = smoothstep(mix, 0, 1);

    // The recording repeats, and every scene keeps its rhythm.
    const clock = time % shapes.SECONDS;
    const lastPeak = shapes.R_PEAKS.findLast((r) => r <= clock);
    const since = lastPeak === undefined ? 9 : clock - lastPeak;
    const beat = Math.exp(-since * 6);

    if (geometry.attributes.aFrom !== built[A.shape]) geometry.setAttribute('aFrom', built[A.shape]);
    if (geometry.attributes.aTo !== built[B.shape]) geometry.setAttribute('aTo', built[B.shape]);
    u.uFrom.value = A.shape;
    u.uTo.value = B.shape;
    u.uMix.value = mix;
    u.uTime.value = time;
    u.uClock.value = clock;
    u.uBeat.value = beat;
    u.uDraw.value = paused ? 10 : time * 4.5;
    u.uLift.value = A.shape === 0 ? smoothstep(p, 0.12, 1) * 1.3 : 0;
    u.uSize.value = lerp(A.size, B.size, ease);
    u.uMaskAmount.value = lerp(A.mask, B.mask, ease);

    const flip = smoothstep(mix, 0.25, 0.75);
    u.uInk.value.fromArray(mixList(A.look.ink, B.look.ink, flip));
    u.uHot.value.fromArray(mixList(A.look.hot, B.look.hot, flip));
    u.uOpaque.value = lerp(A.look.opaque, B.look.opaque, flip);
    const colours = [css(mixList(A.look.bg, B.look.bg, flip)), css(flip < 0.5 ? A.look.fg : B.look.fg)];
    if (painted !== colours.join()) {
      painted = colours.join();
      root.style.setProperty('--bg', colours[0]);
      root.style.setProperty('--fg', colours[1]);
    }

    const [a, b] = [A.camera(p), B.camera(q)];
    const shift = lerp(a.shift, b.shift, ease);
    const back = portrait ? lerp(A.back ?? 1, B.back ?? 1, ease) : 1;
    target.fromArray(mixList(a.to, b.to, ease));
    camera.position.fromArray(mixList(a.at, b.at, ease)).sub(target).multiplyScalar(back).add(target);
    camera.lookAt(target);
    sway.x = lerp(pointer.x, sway.x, Math.exp(-dt * 3));
    sway.y = lerp(pointer.y, sway.y, Math.exp(-dt * 3));
    if (!reduced.matches) {
      const reach = camera.position.distanceTo(target) * 0.14 * shift;
      right.setFromMatrixColumn(camera.matrixWorld, 0);
      camera.position.addScaledVector(right, sway.x * reach);
      camera.position.y += sway.y * reach;
      camera.lookAt(target);
    }
    camera.setViewOffset(vw, vh, portrait ? 0 : -0.2 * shift * vw, portrait ? 0.2 * shift * vh : 0, vw, vh);
    camera.updateMatrixWorld();

    pointer.z *= Math.exp(-dt * 1.5);
    u.uPointer.value.lerp(pointer, 1 - Math.exp(-dt * 10));
    if (reduced.matches) u.uPointer.value.z = 0;

    const paperA = A.shape === 0 || A.shape === 6 ? 1 - smoothstep(mix, 0, 0.6) : 0;
    const paperB = B.shape === 6 && next !== i ? smoothstep(mix, 0.4, 1) : 0;
    const page = sheets[paperB > 0 || A.shape === 6 ? 6 : 0];
    grid.uAlpha.value = Math.max(paperA, paperB);
    grid.uMm.value = page.mm;
    sheet.visible = grid.uAlpha.value > 0;

    // Switch off a new head twice a second, a few layers ahead of the camera.
    headTimer += paused ? 0 : dt;
    if (A.shape === 2 || B.shape === 2) {
      if (headTimer > 0.5 || u.uHead.value < 0) {
        headTimer = 0;
        const ahead = clamp(Math.round(-camera.position.z / shapes.LAYER_GAP) + 4, 0, shapes.LAYERS - 1);
        // Pick from the side of the ring that is not behind the text.
        const side = (portrait ? 8 : 0) + Math.floor(Math.random() * 11) - 5;
        u.uHead.value = ahead * shapes.HEADS + ((side + shapes.HEADS) % shapes.HEADS);
      }
    }

    const onPaper = A.shape === 0 ? 1 - smoothstep(mix, 0, 0.35) : 0;
    const onLoop = i === 1 ? 1 - smoothstep(mix, 0, 0.4) : i === 0 ? smoothstep(mix, 0.65, 1) : 0;
    leadLabels.forEach((el, k) => {
      const at = onPaper > 0 ? sheets[0].labels[k] : shapes.LEAD_ENDS[k];
      put(el, target.fromArray(at), Math.max(onPaper * smoothstep(time * 4.5, (k / 12) * 10, (k / 12) * 10 + 1.5), onLoop), onPaper === 0);
    });
    const onGlobe = A.shape === 4 ? 1 - smoothstep(mix, 0, 0.4) : B.shape === 4 ? smoothstep(mix, 0.7, 1) : 0;
    for (const { el, at } of cityLabels) {
      const facing = target.copy(camera.position).sub(at).normalize().dot(right.copy(at).normalize());
      put(el, at, onGlobe * smoothstep(facing, 0.05, 0.3));
    }

    // Each heartbeat runs through the letters of the name and widens them as it passes.
    if (i === 0 && y < vh) {
      letters.forEach((el, k) => {
        const d = k - since * 26;
        const swell = reduced.matches ? 0 : Math.exp((-d * d) / 5) * 62;
        el.style.fontStretch = `${(88 + swell).toFixed(1)}%`;
      });
    }

    // On narrow screens the project list scrolls over the picture, so the picture steps aside.
    canvas.style.opacity = portrait && A.shape === 5 ? 1 - smoothstep(p, 0.12, 0.3) * (1 - smoothstep(mix, 0, 0.5)) : 1;

    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  new ResizeObserver(measure).observe(document.body);
  root.classList.add('live');
  resize();
  requestAnimationFrame(frame);
}

// Without WebGL the page is still a complete, readable document on plain paper.
start().catch((error) => {
  root.classList.remove('live');
  console.error('3D scene unavailable:', error);
});
