'use client';

import { useEffect, useRef } from 'react';
import { hexToRgb } from '@/ui/color';
import { useCalm } from '@/ui/hooks';

export const MATERIALS = ['Flat', 'Dither', 'Halftone', 'Glass', 'Silk'] as const;
export type MaterialName = (typeof MATERIALS)[number];

const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

/** First the shape: one number for each pixel, its place from dark to light. The surface changes that, and colour comes last. */
const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 uSize; uniform float uDpr, uTime, uMost; uniform int uKind; uniform bool uRow; uniform vec3 uColors[5];
out vec4 color;

vec3 toLab(vec3 c) {
  c = pow(c, vec3(2.2));
  vec3 l = pow(max(vec3(0.0), vec3(dot(c, vec3(.4122, .5363, .0515)), dot(c, vec3(.2119, .6807, .1074)), dot(c, vec3(.0883, .2817, .6300)))), vec3(1.0 / 3.0));
  return vec3(dot(l, vec3(.2105, .7936, -.0041)), dot(l, vec3(1.9780, -2.4286, .4506)), dot(l, vec3(.0259, .7828, -.8087)));
}
vec3 fromLab(vec3 c) {
  vec3 l = vec3(c.x + .3963 * c.y + .2158 * c.z, c.x - .1056 * c.y - .0639 * c.z, c.x - .0895 * c.y - 1.2915 * c.z);
  l = l * l * l;
  return pow(clamp(vec3(dot(l, vec3(4.0767, -3.3077, .2310)), dot(l, vec3(-1.2684, 2.6098, -.3413)), dot(l, vec3(-.0042, -.7034, 1.7076))), 0.0, 1.0), vec3(1.0 / 2.2));
}
vec3 inkAt(float v) {
  v = clamp(v, 0.0, 1.0) * 4.0;
  int i = min(int(v), 3);
  return fromLab(mix(toLab(uColors[i]), toLab(uColors[i + 1]), v - float(i)));
}
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
float bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v = v * 4 + ((x ^ y) * 2 + y); }
  return (float(v) + 0.5) / 64.0;
}
/** Light from under the board, that the names on both sides stay clear of. */
float shape(vec2 p) {
  vec2 q = p / uSize;
  float drift = 0.05 * sin(uTime * 0.4 + q.x * 5.0);
  if (uRow) return clamp(1.05 - length((q - vec2(1.05, -0.15)) * vec2(0.75, 0.95)) + drift, 0.0, 1.0);
  if (uKind == 3) {
    float middle = 0.40 + 0.17 * sin(q.x * 4.6 + 0.5 + uTime * 0.35) + 0.05 * sin(q.x * 11.0 - uTime * 0.5);
    float band = 1.0 - abs(q.y - middle) / 0.36;
    return smoothstep(0.0, 1.0, band) * smoothstep(1.0, 0.62, q.x) * smoothstep(-0.05, 0.3, q.x);
  }
  vec2 from = uKind == 2 ? vec2(0.36, 1.18) : vec2(0.42, -0.22);
  float reach = length((q - from) * vec2(1.25, 1.0));
  if (uKind == 4) return smoothstep(-0.1, 0.35, q.x) * smoothstep(0.95, 0.6, q.x);
  return smoothstep(0.95, 0.05, reach + drift) * smoothstep(0.86, 0.6, q.x) * (0.5 + 0.5 * smoothstep(0.02, 0.3, q.x));
}
void main() {
  // From the bottom left, in CSS pixels.
  vec2 p = gl_FragCoord.xy / uDpr;
  vec3 c;
  if (uKind == 1) {
    ivec2 cell = ivec2(floor(p / 4.0));
    float v = shape((vec2(cell) + 0.5) * 4.0) * uMost * 4.0;
    c = uColors[int(min(4.0, floor(v + bayer(cell))))];
  } else if (uKind == 2) {
    float size = 14.0; float a = 0.52; mat2 turn = mat2(cos(a), sin(a), -sin(a), cos(a));
    vec2 g = turn * p / size; vec2 middle = transpose(turn) * ((floor(g) + 0.5) * size);
    float v = shape(middle) * uMost * 4.0; float step_ = min(3.0, floor(v));
    float r = sqrt(fract(v)) * 0.74; float d = length(fract(g) - 0.5);
    c = mix(uColors[int(step_)], uColors[int(step_) + 1], smoothstep(r + 0.05, r - 0.05, d) * step(0.02, fract(v)));
  } else if (uKind == 3) {
    float wide = uRow ? 26.0 : 46.0; float rib = floor(p.x / wide), x = fract(p.x / wide);
    vec2 bent = vec2((rib + 0.5 + (x - 0.5) * 3.4) * wide, p.y + (x - 0.5) * (uRow ? 34.0 : 90.0));
    float v = shape(bent);
    v = v * (0.8 + 0.2 * smoothstep(1.0, 0.3, x)) + v * 0.22 * smoothstep(0.07, 0.0, x);
    c = inkAt(v * uMost);
  } else {
    float tall = uRow ? 210.0 : uSize.y; vec2 q = p / tall;
    float t = uTime * 0.06;
    #define FOLD(s) (sin((s).y * 7.0 - (s).x * 3.6 + 3.6 * noise((s) * vec2(1.1, 1.5) + t) + 1.1 * noise((s) * 2.3 - t)))
    float h = FOLD(q); float e = 0.01;
    vec2 slope = vec2(FOLD(q + vec2(e, 0.0)) - h, FOLD(q + vec2(0.0, e)) - h) / e;
    vec3 normal = normalize(vec3(-slope * 0.13, 1.0));
    float lit = max(0.0, dot(normal, normalize(vec3(-0.25, 0.75, 0.6))));
    float shine = pow(lit, 22.0);
    float s = shape(p);
    float v = (0.2 + 0.8 * s) * (0.62 * lit * lit + 0.3 * shine + 0.05 * h);
    c = inkAt(v * uMost * 1.2);
  }
  // Too faint to see, but it keeps stripes out of the dark parts.
  if (uKind > 2) c += (hash(gl_FragCoord.xy) - 0.5) / 160.0;
  color = vec4(c, 1.0);
}`;

/** A gradient with a surface, to fill something. It stands still unless `moving`. */
export function Material({ name, colors, most, row, moving }: { name: Exclude<MaterialName, 'Flat'>; colors: readonly string[]; most: number; row?: boolean; moving: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  const inks = colors.join();
  useEffect(() => {
    const el = canvas.current!;
    const gl = el.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(program, 'at');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(program, n);
    gl.uniform1i(u('uKind'), MATERIALS.indexOf(name));
    gl.uniform1i(u('uRow'), Number(!!row));
    gl.uniform1f(u('uMost'), most);
    gl.uniform3fv(u('uColors'), inks.split(',').flatMap((c) => hexToRgb(c)!.map((v) => v / 255)));
    const [time, size, ratio] = [u('uTime'), u('uSize'), u('uDpr')];

    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      if (!el.clientWidth) return;
      const dpr = Math.min(2, devicePixelRatio);
      const [w, h] = [el.clientWidth * dpr, el.clientHeight * dpr].map(Math.round);
      if (el.width !== w || el.height !== h) Object.assign(el, { width: w, height: h });
      gl.viewport(0, 0, w, h);
      gl.uniform1f(ratio, dpr);
      gl.uniform2f(size, el.clientWidth, el.clientHeight);
      gl.uniform1f(time, now / 1000);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const moves = moving && !calm;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // It's slow, so a few pictures a second are plenty.
      if (now - last < 45) return;
      last = now;
      draw(now);
    };
    const resize = new ResizeObserver(() => draw(moves ? performance.now() : 0));
    resize.observe(el);
    if (moves) frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      gl.deleteProgram(program);
    };
  }, [name, inks, most, row, moving, calm]);
  return <canvas ref={canvas} className="material" aria-hidden />;
}
