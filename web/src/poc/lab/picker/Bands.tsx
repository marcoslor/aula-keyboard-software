'use client';

import { useEffect, useRef, useState } from 'react';
import { colorwaysOf, type Colorway, type ColorwayId } from '@/lib/colorways';
import { MODELS } from '@/lib/models';
import { useStore } from '@/state/store';
import { hexToRgb } from '@/ui/color';
import { useCalm, useNarrow } from '@/ui/hooks';
import { bayer } from '../dither';
import { choose, closePicker, useThere } from './state';

const CELL = 3;
/** How much more of the room the one in view gets. */
const WIDE = 2.4;
/** Over how many cells a band turns into the next. */
const SEAM = 14;

/** From its keys at the top to its room at the bottom. */
const shadesOf = (c: Colorway) => [c.fade?.[1] ?? c.caps.alpha.cap, c.fade?.[4] ?? c.caps.mod.cap, c.lit.field].map((hex) => hexToRgb(hex)!);

function paint(canvas: HTMLCanvasElement, bands: readonly (readonly (readonly number[])[])[], edges: readonly number[], lying: boolean) {
  const [w, h] = [Math.ceil(canvas.parentElement!.clientWidth / CELL), Math.ceil(canvas.parentElement!.clientHeight / CELL)];
  if (canvas.width !== w || canvas.height !== h) {
    Object.assign(canvas, { width: w, height: h });
    Object.assign(canvas.style, { width: `${w * CELL}px`, height: `${h * CELL}px` });
  }
  const ctx = canvas.getContext('2d', { alpha: false })!;
  const picture = ctx.createImageData(w, h);
  const cells = new Uint32Array(picture.data.buffer);
  const inks = bands.map((b) => b.map(([r, g, b]) => (255 << 24) | (b << 16) | (g << 8) | r));
  // Bands are side by side, or one under the other. `along` goes across them, and the pattern repeats every eight cells.
  const [along, deep] = lying ? [h, w] : [w, h];
  const seam = lying ? SEAM / 2 : SEAM;
  const whose = new Uint8Array(along * 8);
  for (let k = 0; k < 8; k++) {
    for (let j = 0; j < along; j++) {
      const at = j + ((lying ? bayer(k, j) : bayer(j, k)) - 0.5) * seam;
      let i = 0;
      while (i < bands.length - 1 && at >= edges[i + 1] * along) i++;
      whose[k * along + j] = i;
    }
  }
  const order = Float32Array.from({ length: 64 }, (_, i) => bayer(i & 7, i >> 3));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = order[(y & 7) * 8 + (x & 7)];
      // Names are at the end of a band, or at the start of one that lies down.
      const down = (lying ? w - x : y) / deep;
      // Two turns, one into the other colour of the keys and one into the room.
      const [a, b] = lying ? [(down - 0.02) / 0.14, (down - 0.16) / 0.2] : [(down - 0.02) / 0.34, (down - 0.4) / 0.38];
      const i = lying ? whose[(x & 7) * along + y] : whose[(y & 7) * along + x];
      cells[y * w + x] = inks[i][b > t ? 2 : a > t ? 1 : 0];
    }
  }
  ctx.putImageData(picture, 0, 0);
}

/** The room is in all the colours there are, and the keyboard wears the one that's pointed at. */
export function Bands() {
  const { model, colorway } = useStore();
  const { models, linked } = useThere();
  const colours = colorwaysOf(MODELS[model]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const lying = useNarrow();
  /** What it goes back to when nothing is pointed at. */
  const [kept, setKept] = useState<ColorwayId>(colorway);
  const wide = useRef<number[]>([]);
  const goal = useRef(0);
  const wake = useRef<() => void>(() => {});

  useEffect(() => {
    goal.current = colours.findIndex((c) => c.id === colorway);
    wake.current();
  });
  useEffect(() => {
    const colours = colorwaysOf(MODELS[model]);
    const bands = colours.map(shadesOf);
    wide.current = colours.map((_, i) => (i === goal.current ? WIDE : 1));
    let frame = 0;
    let last = 0;
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      let moving = false;
      wide.current = wide.current.map((w, i) => {
        const to = i === goal.current ? WIDE : 1;
        if (calm || Math.abs(to - w) < 0.004) return to;
        moving = true;
        return w + (to - w) * (1 - Math.exp(-dt * 11));
      });
      const all = wide.current.reduce((a, b) => a + b, 0);
      let at = 0;
      const edges = wide.current.map((w) => (at += w) / all - w / all);
      paint(canvas.current!, bands, edges, lying);
      [...row.current!.children].forEach((e, i) => ((e as HTMLElement).style.flexGrow = `${wide.current[i]}`));
      frame = moving ? requestAnimationFrame(draw) : 0;
    };
    wake.current = () => {
      if (frame) return;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };
    const size = new ResizeObserver(() => wake.current());
    size.observe(canvas.current!.parentElement!);
    wake.current();
    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      size.disconnect();
    };
  }, [model, calm, lying]);

  return (
    <>
      <div className="bands-box">
        <canvas ref={canvas} className="bands-room" aria-hidden />
        <div ref={row} className="bands" role="group" aria-label="Colour" onPointerLeave={() => choose(model, kept)}>
          {colours.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.id === colorway}
              style={{ color: c.lit.ink }}
              onPointerEnter={(e) => e.pointerType !== 'touch' && choose(model, c.id)}
              onFocus={(e) => e.currentTarget.matches(':focus-visible') && choose(model, c.id)}
              onClick={() => (choose(model, c.id), closePicker(true))}
            >
              <span>{c.name}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="names" role="group" aria-label="Which keyboard">
        {linked ? (
          <strong>{MODELS[model].name}</strong>
        ) : (
          models.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === model} onClick={() => (choose(m.id), setKept(useStore.getState().colorway))}>
              {m.name}
            </button>
          ))
        )}
      </div>
    </>
  );
}
