'use client';

import { useEffect, useRef } from 'react';
import { useStore } from '@/state/store';
import { hexToRgb } from './color';
import { useCalm } from './hooks';
import { CELL } from './dither';
import { RINGS, ease, onFrame, pointer, ring, rings } from './motion';

const VERTEX = `#version 300 es
in vec2 at; void main() { gl_Position = vec4(at, 0.0, 1.0); }`;

/** The noise repeats after this many squares, a power of two, so the drift can start over and never gets too large to be exact. */
const LOOP = 256;
/** Squares a second: across and up for the large swells, then for the small ones. */
const DRIFT = [0.11, -0.16, -0.21, 0.13];

// One pixel for each cell. The page scales them up.
const FRAGMENT = `#version 300 es
precision highp float; precision highp int;
uniform vec2 uSize; uniform float uCell, uGlow, uTurn; uniform vec4 uDrift; uniform bool uCorner, uTall; uniform vec4 uBoard;
uniform vec3 uColors[5], uBefore[5], uHalo; uniform vec4 uRings[${RINGS}]; uniform vec2 uFill;
out vec4 color;

float bayer(ivec2 p) {
  int v = 0;
  for (int i = 0; i < 3; i++) { int x = (p.x >> i) & 1, y = (p.y >> i) & 1; v = v * 4 + ((x ^ y) * 2 + y); }
  return (float(v) + 0.5) / 64.0;
}
// In whole numbers. With fractions, two squares can round the corner they share differently, and then their edge shows.
float hash(ivec2 p) {
  uvec2 q = uvec2(p) * uvec2(1597334673u, 3812015801u);
  uint n = (q.x ^ q.y) * 1597334673u;
  n = (n ^ (n >> 15)) * 2246822519u;
  return float(n >> 8) / 16777216.0;
}
float corner(ivec2 p) { return hash(p & ${LOOP - 1}); }
float noise(vec2 p) {
  vec2 whole = floor(p), f = p - whole; f = f * f * (3.0 - 2.0 * f);
  ivec2 i = ivec2(whole);
  return mix(mix(corner(i), corner(i + ivec2(1, 0)), f.x), mix(corner(i + ivec2(0, 1)), corner(i + ivec2(1, 1)), f.x), f.y);
}
/** How much of the light gets to a place: it ends before the words begin. */
float clearing(vec2 p) {
  if (uCorner) return 1.0;
  float wide = uBoard.y - uBoard.x;
  return uTall ? smoothstep(uBoard.z - 20.0, uBoard.z + wide * 0.16, p.y) : smoothstep(uBoard.y + 60.0, uBoard.y - wide * 0.16, p.x);
}
/** How light it is at a place, from the bottom left in CSS pixels. uBoard is the box the keyboard has: left, right, bottom, top. */
float light(vec2 p) {
  if (uCorner) { vec2 q = p / uSize; return 0.72 * clamp(1.05 - length((q - vec2(1.05, -0.15)) * vec2(0.75, 0.95)), 0.0, 1.0); }
  float wide = uBoard.y - uBoard.x, middle = (uBoard.x + uBoard.y) * 0.5;
  // From under the keyboard, or from over it when what there is to choose stands below.
  vec2 from = uTall ? vec2(middle, uSize.y + wide * 0.10) : vec2(middle, min(0.0, uBoard.z) - wide * 0.14);
  return (uTall ? 0.56 : 0.78) * smoothstep(wide * (uTall ? 0.72 : 0.80), wide * 0.04, length((p - from) * vec2(0.86, 1.0)));
}
void main() {
  ivec2 cell = ivec2(gl_FragCoord.xy);
  vec2 p = (vec2(cell) + 0.5) * uCell;
  float open = clearing(p);
  // Slow swells, and only where there's light.
  float swell = noise(p / 170.0 + uDrift.xy) * 0.65 + noise(p / 62.0 + uDrift.zw) * 0.35;
  float v = light(p) * open * uGlow * (0.72 + 0.56 * swell) * 4.0;
  // It fills up while something is on its way to or from the keyboard.
  if (uFill.y > 0.0) {
    float top = uFill.x * uSize.y * 1.08 + (swell - 0.5) * 70.0;
    v += uFill.y * open * smoothstep(top + 40.0, top - 50.0, p.y) * (0.5 + 0.7 * smoothstep(-160.0, 0.0, p.y - top));
  }
  float reach = uCorner ? 90.0 : 170.0;
  float near = length(p - uHalo.xy) / reach;
  v += uHalo.z * exp(-near * near * 2.2);
  for (int i = 0; i < ${RINGS}; i++) {
    vec4 r = uRings[i];
    if (r.w <= 0.0) continue;
    float off = (length(p - r.xy) - r.z) / (18.0 + r.z * 0.10);
    v += r.w * exp(-off * off);
  }
  // Behind words it's never more than a few cells.
  v = min(v, mix(1.25, 4.0, open));
  int shade = int(clamp(floor(v + bayer(cell)), 0.0, 4.0));
  // New colours come in cell by cell, from the bottom up.
  bool turned = uTurn >= 1.0 || uTurn * 1.5 > hash(cell) * 0.5 + p.y / uSize.y;
  color = vec4(turned ? uColors[shade] : uBefore[shade], 1.0);
}`;

export interface Box {
  left: number;
  right: number;
  bottom: number;
  top: number;
}

const flat = (colors: readonly string[]) => colors.flatMap((c) => hexToRgb(c)!.map((v) => v / 255));

interface Painter {
  gl: WebGL2RenderingContext;
  at(name: string): WebGLUniformLocation | null;
}
/**
 * One for every room there is. Browsers keep only so many, and take the oldest
 * away when there are more: that would be the keyboard's.
 */
let shared: Painter | null = null;
const painter = (): Painter | null => (shared && !shared.gl.isContextLost() ? shared : (shared = start(document.createElement('canvas'))));

function start(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return null;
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
  const place = gl.getAttribLocation(program, 'at');
  gl.enableVertexAttribArray(place);
  gl.vertexAttribPointer(place, 2, gl.FLOAT, false, 0, 0);
  const known = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => known.get(name) ?? (known.set(name, gl.getUniformLocation(program, name)), known.get(name)!);
  return { gl, at };
}

/** What the app is doing, as light: how bright the room is, and how far something has got. */
function mood() {
  const { matching, notice, saving, device } = useStore.getState();
  const busy = saving || device.status === 'connecting' || device.status === 'writing';
  return {
    // Nothing next to the colours that are being compared.
    glow: matching ? 0 : notice?.kind === 'asleep' || notice?.kind === 'error' ? 0.35 : 1,
    busy: busy && !matching && notice?.kind !== 'asleep',
    progress: device.progress,
    done: notice?.kind === 'done',
  };
}

/** The light in the room, in cells. `board` is where the keyboard is, and without one it comes from a corner. */
export function Room({ colors, board, tall }: { colors: readonly string[]; board?: Box; tall?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  const now = useRef({ colors, board, tall });
  const redraw = useRef<(() => void) | null>(null);

  useEffect(() => {
    now.current = { colors, board, tall };
    redraw.current?.();
  }, [colors, board, tall]);

  useEffect(() => {
    const el = canvas.current!;
    const box = el.parentElement!;
    const ctx = el.getContext('2d', { alpha: false })!;
    const born = performance.now();
    const halo = { x: 0, y: 0, z: 0 };
    const fill = { at: 0, on: 0 };
    let glow = 1;
    let wasDone = mood().done;
    let [shown, before, turn] = [now.current.colors, now.current.colors, 1];

    const draw = (time: number, dt: number) => {
      const { colors, board, tall } = now.current;
      const [w, h] = [box.clientWidth, box.clientHeight];
      if (!w || !h) return;
      const cell = board ? 3 : CELL;
      const [cols, rows] = [Math.ceil(w / cell), Math.ceil(h / cell)];
      if (el.width !== cols || el.height !== rows) {
        Object.assign(el, { width: cols, height: rows });
        Object.assign(el.style, { width: `${cols * cell}px`, height: `${rows * cell}px` });
      }
      const height = rows * cell;
      const { left, top } = box.getBoundingClientRect();

      if (colors !== shown) {
        [before, turn] = [shown, calm ? 1 : 0];
        shown = colors;
      }
      turn = Math.min(1, turn + dt / 0.7);
      const m = board ? mood() : null;
      glow = calm ? (m?.glow ?? 1) : ease(glow, m?.glow ?? 1, dt, 0.8);
      if (m) {
        if (m.busy && fill.on < 0.02) fill.at = 0;
        fill.on = ease(fill.on, m.busy ? 1 : 0, dt, m.busy ? 0.3 : 0.9);
        // Once it's done it fills to the top on the way out.
        fill.at = ease(fill.at, m.busy ? m.progress : 1, dt, 0.35);
        if (m.done && !wasDone && !calm) ring(left + (board!.left + w - board!.right) / 2, top + (board!.top + h - board!.bottom) / 2, 2.2);
        wasDone = m.done;
      }
      const inside = pointer.over && !calm;
      if (halo.z < 0.02) Object.assign(halo, { x: pointer.x, y: pointer.y });
      halo.x = ease(halo.x, pointer.x, dt, 0.16);
      halo.y = ease(halo.y, pointer.y, dt, 0.16);
      halo.z = ease(halo.z, inside ? (pointer.down ? 1.5 : 0.75) : 0, dt, 0.3);

      const by = painter();
      if (!by) return;
      const { gl, at } = by;
      // It only grows, because making it another size takes long.
      if (gl.canvas.width < cols) gl.canvas.width = cols;
      if (gl.canvas.height < rows) gl.canvas.height = rows;
      gl.viewport(0, 0, cols, rows);
      gl.uniform2f(at('uSize'), w, height);
      gl.uniform1f(at('uCell'), cell);
      gl.uniform4fv(at('uDrift'), DRIFT.map((v) => (calm ? 0 : ((v * time) / 1000) % LOOP)));
      gl.uniform1f(at('uGlow'), glow);
      gl.uniform1f(at('uTurn'), turn);
      gl.uniform2f(at('uFill'), fill.at, fill.on < 0.02 ? 0 : fill.on);
      gl.uniform3f(at('uHalo'), halo.x - left, height - (halo.y - top), halo.z);
      gl.uniform4fv(
        at('uRings'),
        Array.from({ length: RINGS }, (_, i) => {
          const r = rings[i];
          // Something that has just opened doesn't get the click that opened it halfway through.
          if (!r || calm || (!board && r.at < born - 400)) return [0, 0, 0, 0];
          const t = (time - r.at) / 1000;
          return [r.x - left, height - (r.y - top), t * 620, Math.max(0, r.force * 1.5 * Math.exp(-t * 2.6) - 0.03)];
        }).flat(),
      );
      gl.uniform1i(at('uCorner'), Number(!board));
      gl.uniform1i(at('uTall'), Number(!!tall));
      if (board) gl.uniform4f(at('uBoard'), board.left, w - board.right, board.bottom, h - board.top);
      gl.uniform3fv(at('uColors'), flat(shown));
      gl.uniform3fv(at('uBefore'), flat(before));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      ctx.drawImage(gl.canvas, 0, gl.canvas.height - rows, cols, rows, 0, 0, cols, rows);
    };

    const still = () => draw(performance.now(), 0);
    redraw.current = still;
    const size = new ResizeObserver(still);
    size.observe(box);
    // Without motion it's drawn when something about it changes.
    const stop = calm ? (board ? useStore.subscribe(still) : () => {}) : onFrame(draw);
    return () => {
      redraw.current = null;
      size.disconnect();
      stop();
    };
    // What it shows is read as it draws.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm]);

  return <canvas ref={canvas} className="room" aria-hidden />;
}
