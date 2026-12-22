import { SECONDS } from './shapes.js';

// The point cloud. Two shapes are bound at a time (from, to) and uMix moves points between them.
// Shape ids: 0 paper, 1 loop, 2 heads, 3 racks, 4 globe, 5 pawn, 6 rhythm strip.
export const pointsVertex = /* glsl */ `
attribute vec4 aFrom;
attribute vec4 aTo;
attribute float aRand;
uniform int uFrom, uTo;
uniform float uMix, uClock, uTime, uBeat, uLift, uDraw, uHead, uAspect, uScale, uSize, uMaskAmount;
uniform vec3 uPointer;
uniform bool uPortrait;
varying float vGlow;
varying float vAlpha;

float tail(float t, float speed) { return exp(-mod(uClock - t, ${SECONDS.toFixed(1)}) * speed); }

vec3 place(int shape, vec4 a, out float glow, out float alpha) {
  vec3 p = a.xyz;
  glow = 0.0;
  alpha = 1.0;
  if (shape == 0 || shape == 6) {
    p.z = a.z * uLift;
    glow = tail(a.w, shape == 0 ? 5.0 : 2.5);
    if (shape == 0) alpha = step(a.w, uDraw);
  } else if (shape == 1) {
    p *= 1.0 + uBeat * 0.07;
    if (a.w < 0.0) {
      alpha = 0.22;
    } else {
      glow = tail(a.w, 9.0);
      alpha = 0.16 + glow * 0.6;
    }
  } else if (shape == 2) {
    if (a.w < 0.0) {
      p.z = -mod(-p.z + uTime * 3.0, 49.6);
      alpha = 0.3;
    } else {
      float layer = floor(a.w / 32.0);
      float wave = exp(-abs(layer - mod(uTime * 9.0, 40.0)) * 0.7);
      glow = 1.0 - step(0.5, abs(a.w - uHead));
      p += glow * (vec3(fract(aRand * 91.7), fract(aRand * 47.3), fract(aRand * 13.1)) - 0.5) * 0.9;
      alpha = 0.42 + wave * 0.5 + glow;
    }
  } else if (shape == 3) {
    if (a.w < 0.0) {
      alpha = 0.3;
    } else {
      float on = step(0.62, fract(a.w * 17.0 + floor(uTime * (1.0 + a.w * 5.0)) * 0.377));
      glow = on * step(0.72, fract(a.w * 53.0));
      alpha = 0.16 + on * (0.5 + uBeat * 0.5);
    }
  } else if (shape == 4) {
    float facing = dot(normalize(p), normalize(cameraPosition - p));
    float front = smoothstep(-0.05, 0.3, facing);
    if (a.w > 4.5) {
      glow = 1.0;
      alpha = front * (0.12 + uBeat * 0.2);
    } else if (a.w >= 1.0) {
      float run = fract(a.w) - fract(uTime * 0.22 + floor(a.w) * 0.31);
      glow = exp(-mod(-run, 1.0) * 9.0);
      alpha = (0.1 + glow * 0.6) * smoothstep(-0.5, 0.1, facing);
    } else {
      alpha = (a.w < 0.0 ? 0.22 : 0.6) * front + 0.03;
    }
  } else {
    glow = a.w * step(0.93, aRand);
    alpha = a.w > 0.5 ? 0.75 : 0.28;
  }
  return p;
}

void main() {
  float glowA, glowB, alphaA, alphaB;
  vec3 a = place(uFrom, aFrom, glowA, alphaA);
  vec3 b = place(uTo, aTo, glowB, alphaB);
  float m = smoothstep(aRand * 0.45, aRand * 0.45 + 0.55, uMix);
  vec3 p = mix(a, b, m);
  p += m * (1.0 - m) * 5.0 * sin(p.yzx * 0.9 + aRand * 6.283 + uTime * 0.4);

  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vec4 clip = projectionMatrix * view;
  vec2 ndc = clip.xy / clip.w;
  vec2 away = (ndc - uPointer.xy) * vec2(uAspect, 1.0);
  float push = exp(-dot(away, away) * 45.0) * uPointer.z;
  clip.xy += normalize(away + 1e-4) * push * 0.09 * clip.w * vec2(1.0 / uAspect, 1.0);
  gl_Position = clip;

  vGlow = mix(glowA, glowB, m);
  // Points thin out behind the text column so the copy stays readable.
  float side = uPortrait ? smoothstep(-0.25, 0.2, ndc.y) : smoothstep(-0.25, 0.12, ndc.x);
  float near = smoothstep(0.3, 1.6, -view.z);
  vAlpha = mix(alphaA, alphaB, m) * mix(1.0, mix(0.04, 1.0, side), uMaskAmount) * near;
  gl_PointSize = clamp(uSize * (0.7 + aRand * 0.6 + vGlow * 0.9) * uScale / -view.z, 1.0, uScale * 0.02);
}`;

export const pointsFragment = /* glsl */ `
uniform vec3 uInk, uHot;
uniform float uOpaque;
varying float vGlow;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = smoothstep(1.0, mix(0.0, 0.6, uOpaque), d) * clamp(vAlpha, 0.0, 1.0);
  if (a < 0.004) discard;
  // Premultiplied: with uOpaque at 0 the points add light, at 1 they cover like ink.
  gl_FragColor = vec4(mix(uInk, uHot, clamp(vGlow, 0.0, 1.0)) * a, a * uOpaque);
}`;

export const gridVertex = /* glsl */ `
varying vec2 vPos;
void main() {
  vPos = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

// ECG paper: 1 mm and 5 mm squares.
export const gridFragment = /* glsl */ `
uniform float uMm, uAlpha;
uniform vec2 uOrigin;
varying vec2 vPos;
float lines(vec2 p, float width) {
  vec2 w = fwidth(p);
  vec2 d = abs(fract(p - 0.5) - 0.5) / w;
  vec2 l = (1.0 - smoothstep(width - 0.5, width + 0.5, d)) * (1.0 - smoothstep(0.2, 0.6, w));
  return max(l.x, l.y);
}
void main() {
  vec2 mm = (vPos - uOrigin) / uMm;
  float a = max(lines(mm, 0.5) * 0.3, lines(mm / 5.0, 0.8) * 0.75);
  a *= uAlpha * (1.0 - smoothstep(14.0, 30.0, length(vPos)));
  gl_FragColor = vec4(vec3(0.86, 0.46, 0.43) * a, a);
}`;
