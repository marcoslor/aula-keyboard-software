'use client';

import { createContext, useContext, useEffect, useRef } from 'react';
import { COLORWAYS, fadeOf, toneIn, type Colorway } from '@/lib/colorways';
import { EffectSim, GhostTyper, STRIP_LEDS, StripSim, effectInfo, stripMoves, type Lighting, type StripShow } from '@/lib/effects';
import type { RGB } from '@/lib/hid/protocol';
import type { Layout } from '@/lib/layout';
import { MODELS, type Model, type ModelId } from '@/lib/models';
import { ShowSim, type ShowId } from '@/lib/shows';
import { lightOnScreen, type Tone } from '@/lib/tone';
import type { Draft } from '@/state/draft';
import { isDim, useStore } from '@/state/store';
import { hexToRgb, mix, rgbToHex } from './color';
import { useCalm } from './hooks';
import { lightingOf } from './selectors';
import { useTone } from './tone';

/** What a preview plays. */
interface Player<T> {
  /** Moves on by `dt` seconds. False if that changed nothing. */
  step(value: T, dt: number): boolean;
  draw(ctx: CanvasRenderingContext2D, value: T): void;
  /** Whether it goes on changing by itself. */
  moves(value: T): boolean;
}

/** One on the page. `play` says whether there's more to come. */
interface Running {
  play: (dt: number) => boolean;
  seen: boolean;
  live: boolean;
}

/** Every preview shares one animation loop, which rests while none of those in view moves. */
const running = new Map<Element, Running>();
/** About 20 frames a second: they are small, and there can be 20 of them. All in one go, so the page around them rests in between. */
const FRAME_MS = 45;
let last = 0;
let frame = 0;
function loop(now: number) {
  // Browsers see to this themselves, except while the small window is open.
  if (document.hidden) {
    frame = 0;
    return;
  }
  frame = requestAnimationFrame(loop);
  if (now - last < FRAME_MS) return;
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
  last = now;
  let live = false;
  for (const r of running.values()) {
    if (r.seen && r.live) r.live = r.play(dt);
    live ||= r.seen && r.live;
  }
  if (live) return;
  cancelAnimationFrame(frame);
  frame = 0;
}
function wake(r: Running | undefined) {
  if (!r) return;
  r.live = true;
  if (frame || !r.seen || document.hidden) return;
  last = performance.now() - FRAME_MS;
  frame = requestAnimationFrame(loop);
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => running.forEach(wake));
/** Scrolled away, or in a closed menu, nobody sees them. */
const watcher =
  typeof IntersectionObserver === 'undefined'
    ? null
    : new IntersectionObserver((changes) => {
        for (const { target, isIntersecting } of changes) {
          const r = running.get(target);
          if (!r) continue;
          r.seen = isIntersecting;
          if (isIntersecting) wake(r);
        }
      });
function animate(canvas: Element, play: Running['play']) {
  running.set(canvas, { play, seen: false, live: true });
  watcher!.observe(canvas);
  return () => {
    watcher!.unobserve(canvas);
    running.delete(canvas);
  };
}

/** An LED in the dark: never quite black, so the shape stays visible. */
const one = new Float32Array(3);
const seen = new Float32Array(3);
export const led = (tone: Tone, rgb: Float32Array, i: number) => {
  for (let c = 0; c < 3; c++) one[c] = rgb[i * 3 + c];
  lightOnScreen(tone, one, seen);
  return `rgb(${Math.round(30 + seen[0] * 225)},${Math.round(34 + seen[1] * 221)},${Math.round(46 + seen[2] * 209)})`;
};

/** Starts over when `of` changes. */
function useDrawing<T>(of: string | null, value: T, start: () => Player<T>) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const current = useRef(value);
  const begin = useRef(start);
  const redraw = useRef<(() => void) | null>(null);
  const wide = useRef(0);
  const calm = useCalm();
  // Without motion, redraw only when the settings change.
  const still = calm ? JSON.stringify(value) : null;

  useEffect(() => {
    current.current = value;
    begin.current = start;
    // Another size empties it.
    const { width } = canvas.current!;
    if (width !== wide.current) redraw.current?.();
    wide.current = width;
    wake(running.get(canvas.current!));
  });
  useEffect(() => {
    const ctx = context(canvas.current!);
    const player = begin.current();
    // Under way from the start.
    for (let i = 0; i < 45; i++) player.step(current.current, 0.033);
    let drawn = current.current;
    player.draw(ctx, drawn);
    // The browser can lose what's on a canvas, and says when it can be drawn again.
    const el = canvas.current!;
    const again = () => player.draw(ctx, drawn);
    redraw.current = again;
    el.addEventListener('contextrestored', again);
    const stop = calm ? null : animate(el, (dt) => {
      const now = current.current;
      if (player.step(now, dt) || now !== drawn) player.draw(ctx, now);
      drawn = now;
      return player.moves(now);
    });
    return () => {
      redraw.current = null;
      stop?.();
      el.removeEventListener('contextrestored', again);
    };
  }, [calm, still, of]);
  return canvas;
}

/** The key lights of a preview. */
function keyPlayer(model: ModelId, seed: number) {
  const sim = new EffectSim(MODELS[model], seed * 7919);
  const typist = new GhostTyper(seed);
  let shown = { version: -1, tone: null as Tone | null };
  return {
    rgb: sim.out,
    step(l: Lighting, tone: Tone, dt: number): boolean {
      if (effectInfo(l.effect).reactive) {
        const key = typist.step(dt, l.effect);
        if (key !== null) sim.press(key);
      }
      sim.step(dt, l);
      if (shown.version === sim.version && shown.tone === tone) return false;
      shown = { version: sim.version, tone };
      return true;
    },
    moves: () => !sim.still,
  };
}

/** Pictures of a few pixels are kept in ordinary memory: the graphics card takes longer to be asked than they take to fill. */
const context = (canvas: HTMLCanvasElement) => canvas.getContext('2d', { willReadFrequently: canvas.width <= COLS })!;

/** What each cell of a small picture of the board shows: the key there, or the nearest. */
const COLS = 19;
const ROWS = 6;
const cells = new WeakMap<Layout, readonly number[]>();
function cellsOf(layout: Layout): readonly number[] {
  const kept = cells.get(layout);
  if (kept) return kept;
  const made = Array.from({ length: COLS * ROWS }, (_, i) => {
    const x = ((i % COLS) + 0.5) * (layout.width / COLS);
    const row = Math.floor(i / COLS);
    const off = layout.keys.map((k) => Math.max(0, k.x - x, x - k.x - k.w) + Math.max(0, k.row - row, row - k.row - k.h + 1) * 1.5);
    return off.indexOf(Math.min(...off));
  });
  cells.set(layout, made);
  return made;
}
/** Unlit letters still have to be read. */
const FLOOR = [84, 100, 122];
const cell = new Float32Array(3);
function fillCell(image: ImageData, i: number, tone: Tone, rgb: ArrayLike<number>, from: number) {
  for (let c = 0; c < 3; c++) cell[c] = rgb[from * 3 + c];
  lightOnScreen(tone, cell, cell);
  // The brighter the light, the less it needs, so full colours stay full.
  const dark = 1 - 0.8 * Math.max(cell[0], cell[1], cell[2]);
  for (let c = 0; c < 3; c++) image.data[i * 4 + c] = FLOOR[c] * dark + cell[c] * (255 - FLOOR[c] * dark);
  image.data[i * 4 + 3] = 255;
}

/** Light alone, to glow around something: where there's less of it, more of what's behind shows. */
function glowCell(image: ImageData, i: number, tone: Tone, rgb: ArrayLike<number>, from: number) {
  for (let c = 0; c < 3; c++) cell[c] = rgb[from * 3 + c];
  lightOnScreen(tone, cell, cell);
  const most = Math.max(cell[0], cell[1], cell[2]);
  for (let c = 0; c < 3; c++) image.data[i * 4 + c] = most ? (cell[c] / most) * 255 : 0;
  image.data[i * 4 + 3] = most * 255;
}

/** Case around the keys of a tiny keyboard, in key units, and its size on the page. */
const EDGE = 0.45;
const TINY = { small: 112, large: 196 };
/** Unlit keys step back this far into the night, so the lit ones stand out on light keyboards too. */
const DUSK = 0.7;
/** Whether the tiny keyboards in here are the large ones, as for something that's chosen. */
export const Large = createContext(false);

const bases = new WeakMap<Colorway, Map<Model, readonly RGB[]>>();
/** What every key looks like with its light off. */
function unlit(model: Model, colorway: Colorway): readonly RGB[] {
  const known = bases.get(colorway) ?? new Map<Model, readonly RGB[]>();
  bases.set(colorway, known);
  const kept = known.get(model);
  if (kept) return kept;
  const rows = colorway.fade && fadeOf(colorway.fade, model);
  const night = hexToRgb(colorway.dim.field)!;
  const made = model.keys.map((k) => mix(hexToRgb(rows?.get(k.row) ?? colorway.caps[toneIn(colorway, k)].cap)!, night, DUSK));
  known.set(model, made);
  return made;
}

interface Look {
  colorway: Colorway;
  /** With the room dark, its case is too. */
  dim: boolean;
  tone: Tone;
}
function useLook(): Look {
  return { colorway: COLORWAYS[useStore((s) => s.colorway)], dim: useStore(isDim), tone: useTone() };
}

/** The keyboard from straight above, in its own colours, with its keys lit. `light` is a key's levels, 0–1. */
function drawTiny(ctx: CanvasRenderingContext2D, model: Model, { colorway, dim, tone }: Look, light: (key: number, into: Float32Array) => void) {
  const { width, height } = ctx.canvas;
  const u = width / (model.width + EDGE * 2);
  const box = (x: number, y: number, w: number, h: number, round: number) => {
    ctx.beginPath();
    ctx.roundRect((x + EDGE) * u, (y + EDGE) * u, w * u, h * u, round * u);
    ctx.fill();
  };
  ctx.clearRect(0, 0, width, height);
  const shade = (hex: string) => (dim ? rgbToHex(mix(hexToRgb(hex)!, hexToRgb(colorway.dim.well)!, 0.86)) : hex);
  // On a small one, round corners take long to draw and can't be seen.
  const sharp = u < 14;
  ctx.fillStyle = shade(colorway.case.bottom);
  box(-EDGE, -EDGE, model.width + EDGE * 2, model.height + EDGE * 2, 0.55);
  ctx.fillStyle = shade(colorway.case.top);
  box(0.14 - EDGE, 0.14 - EDGE, model.width + EDGE * 2 - 0.28, model.height + EDGE * 2 - 0.28, 0.42);
  const caps = unlit(model, colorway);
  model.keys.forEach((k, i) => {
    light(i, cell);
    lightOnScreen(tone, cell, cell);
    const off = 1 - Math.max(cell[0], cell[1], cell[2]);
    const [r, g, b] = caps[i].map((v, c) => Math.round(v * off + cell[c] * 255));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    if (sharp) ctx.fillRect((k.x + 0.05 + EDGE) * u, (k.y + 0.05 + EDGE) * u, (k.w - 0.1) * u, (k.h - 0.1) * u);
    else box(k.x + 0.05, k.y + 0.05, k.w - 0.1, k.h - 0.1, 0.2);
  });
  if (model.knob && colorway.knob) {
    ctx.fillStyle = shade(colorway.knob.ring);
    ctx.beginPath();
    ctx.arc((model.knob.x + EDGE) * u, (model.knob.y + EDGE) * u, 0.5 * u, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The size of a tiny keyboard. It has twice the pixels, for sharp screens. */
function useTiny(model: ModelId) {
  const wide = useContext(Large) ? TINY.large : TINY.small;
  const { width, height } = MODELS[model];
  const tall = Math.round((wide * (height + EDGE * 2)) / (width + EDGE * 2));
  return { className: 'tiny', width: wide * 2, height: tall * 2, style: { width: wide, height: tall }, 'aria-hidden': true } as const;
}

/** An effect on a tiny keyboard. */
export function TinyEffect({ model, lighting, seed }: { model: ModelId; lighting: Lighting; seed: number }) {
  const look = useLook();
  const size = useTiny(model);
  const canvas = useDrawing(model, { l: lighting, ...look }, () => {
    const keys = keyPlayer(model, seed);
    return {
      step: ({ l, tone }, dt) => keys.step(l, tone, dt),
      draw: (ctx, look) => drawTiny(ctx, MODELS[model], look, (i, into) => into.set(keys.rgb.subarray(i * 3, i * 3 + 3))),
      moves: keys.moves,
    };
  });
  return <canvas ref={canvas} {...size} />;
}

/** An animation from the computer on one. */
export function TinyShow({ model, id, seed }: { model: ModelId; id: ShowId; seed: number }) {
  const look = useLook();
  const size = useTiny(model);
  const canvas = useDrawing(`${model} ${id}`, look, () => {
    const sim = new ShowSim(MODELS[model], id, () => PLAIN, seed);
    return {
      step: (_, dt) => (sim.step(dt), true),
      draw: (ctx, look) => drawTiny(ctx, MODELS[model], look, (i, into) => into.set(sim.out.subarray(i * 3, i * 3 + 3))),
      moves: () => true,
    };
  });
  return <canvas ref={canvas} {...size} />;
}

/** Paint on one, as LED levels. */
export function TinyPaint({ model, colors }: { model: ModelId; colors: ReadonlyMap<number, RGB> }) {
  const look = useLook();
  const size = useTiny(model);
  const canvas = useDrawing(model, { colors, ...look }, () => ({
    step: () => false,
    draw: (ctx, { colors, ...look }) =>
      drawTiny(ctx, MODELS[model], look, (i, into) => {
        const levels = colors.get(MODELS[model].keys[i].index);
        for (let c = 0; c < 3; c++) into[c] = (levels?.[c] ?? 0) / 255;
      }),
    moves: () => false,
  }));
  return <canvas ref={canvas} {...size} />;
}

/** An effect as a small blurred picture, to shine through letters or, with `glow`, around something. */
export function EffectLight({ model, lighting, seed, glow }: { model: ModelId; lighting: Lighting; seed: number; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing(model, { l: lighting, tone: useTone() }, () => {
    const keys = keyPlayer(model, seed);
    const image = new ImageData(COLS, ROWS);
    return {
      step: ({ l, tone }, dt) => keys.step(l, tone, dt),
      draw(ctx, { tone }) {
        cellsOf(MODELS[model]).forEach((key, i) => fill(image, i, tone, keys.rgb, key));
        ctx.putImageData(image, 0, 0);
      },
      moves: keys.moves,
    };
  });
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for an animation from the computer. */
const PLAIN = { brightness: 4, speed: 2, text: 'Hello' };
export function ShowLight({ model, id, seed, glow }: { model: ModelId; id: ShowId; seed: number; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing(`${model} ${id}`, { tone: useTone() }, () => {
    const sim = new ShowSim(MODELS[model], id, () => PLAIN, seed);
    const image = new ImageData(COLS, ROWS);
    return {
      step: (_, dt) => (sim.step(dt), true),
      draw(ctx, { tone }) {
        cellsOf(MODELS[model]).forEach((key, i) => fill(image, i, tone, sim.out, key));
        ctx.putImageData(image, 0, 0);
      },
      moves: () => true,
    };
  });
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for paint, as LED levels. */
export function PaintLight({ model, colors }: { model: ModelId; colors: ReadonlyMap<number, RGB> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tone = useTone();
  useEffect(() => {
    const ctx = context(canvas.current!);
    const image = new ImageData(COLS, ROWS);
    const { keys } = MODELS[model];
    cellsOf(MODELS[model]).forEach((key, i) => fillCell(image, i, tone, (colors.get(keys[key].index) ?? [0, 0, 0]).map((c) => c / 255), 0));
    ctx.putImageData(image, 0, 0);
  }, [model, colors, tone]);
  return <canvas ref={canvas} width={COLS} height={ROWS} aria-hidden />;
}

/** The same for a strip. */
export function StripLight({ strip, glow }: { strip: StripShow; glow?: boolean }) {
  const fill = glow ? glowCell : fillCell;
  const canvas = useDrawing(null, { s: strip, tone: useTone() }, () => {
    const sim = new StripSim();
    const image = new ImageData(STRIP_LEDS, 1);
    return {
      step: ({ s }, dt) => (sim.step(dt, s), true),
      draw(ctx, { tone }) {
        for (let i = 0; i < STRIP_LEDS; i++) fill(image, i, tone, sim.out, i);
        ctx.putImageData(image, 0, 0);
      },
      moves: ({ s }) => stripMoves(s),
    };
  });
  return <canvas ref={canvas} width={STRIP_LEDS} height={1} aria-hidden />;
}

const PIC_W = 288;
const PIC_H = 120;
/** Room for the glow around the lights. */
const PIC_RIM = 9;

/** The board in the dark: one dot of light per key, as long as the key is wide, and the glow around them. */
function drawDots(ctx: CanvasRenderingContext2D, { keys, width, height }: Layout, color: (key: number) => string) {
  // Pixels between one light and the next.
  const pitch = Math.min((PIC_W - 2 * PIC_RIM) / width, (PIC_H - 2 * PIC_RIM) / height);
  const dot = pitch * 0.65;
  const inset = (pitch - dot) / 2;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, PIC_W, PIC_H);
  const x0 = (PIC_W - width * pitch) / 2;
  const y0 = (PIC_H - height * pitch) / 2;
  const dots = () => keys.forEach((k, i) => {
    ctx.fillStyle = color(i);
    ctx.beginPath();
    ctx.roundRect(x0 + k.x * pitch + inset, y0 + k.y * pitch + inset, (k.w - 1) * pitch + dot, (k.h - 1) * pitch + dot, dot / 2);
    ctx.fill();
  });
  dots();
  // One blur of the whole picture rather than a shadow for each dot, which go back on top in their own colours.
  ctx.filter = 'blur(6px) brightness(1.3)';
  ctx.drawImage(ctx.canvas, 0, 0);
  ctx.filter = 'none';
  dots();
}

/** The board running one effect. */
export function EffectPreview({ model, lighting, seed }: { model: ModelId; lighting: Lighting; seed: number }) {
  const canvas = useDrawing(model, { l: lighting, tone: useTone() }, () => {
    const keys = keyPlayer(model, seed);
    return {
      step: ({ l, tone }, dt) => keys.step(l, tone, dt),
      draw: (ctx, { tone }) => drawDots(ctx, MODELS[model], (i) => led(tone, keys.rgb, i)),
      moves: keys.moves,
    };
  });
  return <canvas ref={canvas} width={PIC_W} height={PIC_H} aria-hidden />;
}

/** The board in still colours, as LED levels. Drawn only when they change, as there can be dozens. */
export function PaintPreview({ model, colors }: { model: ModelId; colors: ReadonlyMap<number, RGB> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const tone = useTone();
  useEffect(() => {
    const layout = MODELS[model];
    const rgb = new Float32Array(3);
    drawDots(
      canvas.current!.getContext('2d')!,
      layout,
      (i) => {
        const c = colors.get(layout.keys[i].index);
        for (let n = 0; n < 3; n++) rgb[n] = c ? c[n] / 255 : 0;
        return led(tone, rgb, 0);
      },
    );
  }, [model, colors, tone]);
  return <canvas ref={canvas} width={PIC_W} height={PIC_H} aria-hidden />;
}

/** The case around the keys, in small, and room for side lights to shine past it. */
const RIM = 14;
const SPILL = 16;
const SCENE_W = 498;
const SCENE_H = 172;
/** The case with the room lights off, and its strips when they are. */
const CASE = '#4a5462';
const DARK = '#1e222e';

/** The case with holes for the keys, to lay over plain squares of their light: far quicker than a round shape for each. */
function casing(draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SCENE_W;
  canvas.height = SCENE_H;
  draw(canvas.getContext('2d')!);
  return canvas;
}

function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** The whole keyboard, small: its keys, its light strips and its knob. */
export function ScenePreview({ draft, seed }: { draft: Draft; seed: number }) {
  const { badge, edge } = { badge: draft.config.strip('badge'), edge: draft.config.strip('edge') };
  const canvas = useDrawing(draft.model, { l: lightingOf(draft), badge, edge, tone: useTone() }, () => {
    const model = MODELS[draft.model];
    const keys = keyPlayer(draft.model, seed);
    const [bar, sides] = [new StripSim(), new StripSim()];
    const scale = Math.min((SCENE_W - 2 * (RIM + SPILL)) / model.width, (SCENE_H - 2 * RIM) / model.height);
    const caseW = model.width * scale + 2 * RIM;
    const caseX = (SCENE_W - caseW) / 2;
    const [x0, y0] = [caseX + RIM, (SCENE_H - model.height * scale) / 2];
    const cells = model.keys.map((k) => [x0 + k.x * scale + 1.2, y0 + k.y * scale + 1.2, k.w * scale - 2.4, k.h * scale - 2.4] as const);
    const front = casing((ctx) => {
      box(ctx, caseX, 0, caseW, SCENE_H, 18, CASE);
      ctx.globalCompositeOperation = 'destination-out';
      for (const cell of cells) box(ctx, ...cell, 4, '#000');
      ctx.globalCompositeOperation = 'source-over';
      if (!model.knob) return;
      ctx.fillStyle = DARK;
      ctx.beginPath();
      ctx.arc(x0 + model.knob.x * scale, y0 + model.knob.y * scale, scale * 0.5, 0, Math.PI * 2);
      ctx.fill();
    });
    return {
      step(now, dt) {
        bar.step(dt, now.badge);
        sides.step(dt, now.edge);
        return keys.step(now.l, now.tone, dt) || stripMoves(now.badge) || stripMoves(now.edge);
      },
      draw(ctx, { badge, edge, tone }) {
        ctx.clearRect(0, 0, SCENE_W, SCENE_H);
        const along = (from: [number, number], to: [number, number], rgb: Float32Array) => {
          const fill = ctx.createLinearGradient(...from, ...to);
          for (let i = 0; i < STRIP_LEDS; i++) fill.addColorStop((i + 0.5) / STRIP_LEDS, led(tone, rgb, i));
          return fill;
        };
        if (edge.mode && model.strips.edge && !model.slot) {
          // Fainter the further out, on both sides.
          const light = along([0, SCENE_H], [0, 0], sides.out);
          for (const [out, alpha] of [[SPILL, 0.28], [SPILL * 0.6, 0.5], [SPILL * 0.3, 1]]) {
            ctx.globalAlpha = alpha;
            box(ctx, caseX - out, 12 - out / 2, caseW + 2 * out, SCENE_H - 24 + out, 16 + out, light);
          }
          ctx.globalAlpha = 1;
        }
        cells.forEach(([x, y, w, h], i) => {
          ctx.fillStyle = led(tone, keys.rgb, i);
          ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
        });
        ctx.drawImage(front, 0, 0);

        if (model.slot) {
          const own = model.strips.badge ? badge : edge;
          const { x, y, h } = model.slot;
          const [top, bottom] = [y0 + (y - h / 2) * scale, y0 + (y + h / 2) * scale];
          box(ctx, x0 + x * scale - 2, top, 4, bottom - top, 2, own.mode ? along([0, bottom], [0, top], (model.strips.badge ? bar : sides).out) : DARK);
        } else if (model.badge) {
          // Between Page Down and the arrows, as on the real one.
          const bx = x0 + model.badge.x * scale + 3;
          const bw = 3 * scale - 6;
          box(ctx, bx, y0 + (model.badge.y - 0.5) * scale + 6, bw, scale - 12, 6, badge.mode ? along([bx, 0], [bx + bw, 0], bar.out) : DARK);
        }
      },
      moves: ({ badge, edge }) => keys.moves() || stripMoves(badge) || stripMoves(edge),
    };
  });
  return <canvas ref={canvas} width={SCENE_W} height={SCENE_H} aria-hidden />;
}
