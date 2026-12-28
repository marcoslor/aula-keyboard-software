'use client';

import { useEffect, useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { clamp, type RGB } from '@/lib/hid/protocol';
import { MODES, useStore, type Zone } from '@/state/store';
import { fromHsv, rgbToHex, toHsv } from './color';
import { HexInput } from './controls';
import { useCalm } from './hooks';
import { colorTried } from './MatchOffer';
import { useTry } from './trying';
import { CELL, bayer } from './dither';
import type { Choice, Dial, Ink, LampId } from './lamps';
import { ease, onFrame, pointer, rings } from './motion';

export const openLamp = (zone: LampId) => useStore.getState().set({ zone: zone as Zone, coloring: false, trying: null, tryingLive: null });

/** A choice that plays on the board while pointed at. */
export function Pick({ choice, children }: { choice: Choice; children: ReactNode }) {
  const { stop, ...hover } = useTry(choice.sample);
  return (
    <button type="button" className="row" aria-pressed={choice.on} onClick={() => (stop(), choice.pick())} {...hover}>
      {children}
    </button>
  );
}

/** The light itself, one dot for each LED. */
export const Dots = ({ children }: { children: ReactNode }) => <span className="dots">{children}</span>;

export function Sections() {
  const { mode, setMode } = useStore();
  return (
    <nav className="sections" aria-label="Sections">
      {MODES.map((m) => (
        <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>
          {m.name}
        </button>
      ))}
    </nav>
  );
}

/** Drags along something, as a share of its width. */
function useDrag(move: (x: number) => void, done?: () => void) {
  const held = useRef(false);
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    move(clamp((e.clientX - r.left) / r.width, 0, 1));
  };
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      e.currentTarget.setPointerCapture(e.pointerId);
      held.current = true;
      at(e);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => held.current && at(e),
    onPointerUp() {
      held.current = false;
      done?.();
    },
  };
}

/** A slider with a few stops. The further along, the more of its cells are lit, until it's solid. */
export function Steps({ label, dial, done, flow = 1.2 }: { label: string; dial: Dial; done(): void; /** How fast its cells drift. */ flow?: number }) {
  const last = dial.names.length - 1;
  const first = dial.names[0] === 'Off' ? 1 : 0;
  const count = last - first + 1;
  const track = useRef<HTMLDivElement>(null);
  const to = (v: number) => v !== dial.value && dial.set(clamp(v, first, last));
  const drag = useDrag((x) => to(first + Math.min(count - 1, Math.floor(x * count))), done);

  const cells = useRef<HTMLCanvasElement>(null);
  const calm = useCalm();
  const at = (dial.value - first + 1) / count;
  const now = useRef({ at, flow });
  const redraw = useRef<(() => void) | null>(null);
  useEffect(() => {
    now.current = { at, flow };
    redraw.current?.();
  }, [at, flow]);

  useEffect(() => {
    const el = cells.current!;
    const box = track.current!;
    const ctx = el.getContext('2d')!;
    let [edge, phase, halo] = [now.current.at, 0, 0];
    const draw = (time: number, dt: number) => {
      const [w, h] = [Math.ceil(box.clientWidth / CELL), Math.ceil(box.clientHeight / CELL)];
      if (!w || !h) return;
      if (el.width !== w || el.height !== h) {
        Object.assign(el, { width: w, height: h });
        Object.assign(el.style, { width: `${w * CELL}px`, height: `${h * CELL}px` });
      }
      edge = calm ? now.current.at : ease(edge, now.current.at, dt, 0.14);
      phase += dt * now.current.flow;
      const { left, top, right, bottom } = box.getBoundingClientRect();
      const [px, py] = [(pointer.x - left) / CELL, (pointer.y - top) / CELL];
      const over = pointer.over && pointer.x > left - 30 && pointer.x < right + 30 && pointer.y > top - 30 && pointer.y < bottom + 30;
      halo = ease(halo, over && !calm ? (pointer.down ? 0.7 : 0.4) : 0, dt, 0.25);
      const waves = calm ? [] : rings.map((r) => ({ x: (r.x - left) / CELL, y: (r.y - top) / CELL, r: ((time - r.at) / 1000) * 310, f: 0.7 * Math.exp((-(time - r.at) / 1000) * 2.6) }));
      const [r, g, b] = getComputedStyle(box).color.match(/[\d.]+/g)!.map(Number);
      const image = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const along = x / w;
          let v = 0.06 + 1.04 * along;
          // Both ends stay as they are: nearly nothing, and solid.
          if (!calm) v += 0.62 * along * (1 - along) * Math.sin(x * 0.17 + Math.sin(y * 0.5) * 0.5 - phase);
          if (halo > 0.01) v += halo * Math.exp(-((x - px) ** 2 + (y - py) ** 2) / 260);
          for (const n of waves) v += n.f * Math.exp(-(((Math.hypot(x - n.x, y - n.y) - n.r) / 9) ** 2));
          if (v > bayer(x, y)) image.data.set([r, g, b, along <= edge ? 255 : 46], (y * w + x) * 4);
        }
      }
      ctx.putImageData(image, 0, 0);
    };
    const still = () => draw(performance.now(), 0);
    redraw.current = still;
    const size = new ResizeObserver(still);
    size.observe(box);
    const stop = calm ? () => {} : onFrame(draw);
    return () => {
      redraw.current = null;
      size.disconnect();
      stop();
    };
  }, [calm]);

  return (
    <div className="steps">
      <span>{label}</span>
      <strong>{dial.names[dial.value]}</strong>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={first}
        aria-valuemax={last}
        aria-valuenow={dial.value}
        aria-valuetext={dial.names[dial.value]}
        style={{ '--at': at } as CSSProperties}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
          if (!by) return;
          e.preventDefault();
          to(clamp(dial.value + by, first, last));
          done();
        }}
        {...drag}
      >
        <canvas ref={cells} aria-hidden />
        <i />
      </div>
    </div>
  );
}

/** Colours that run into each other cell by cell. */
function Blend({ of }: { of: readonly RGB[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify(of);
  useEffect(() => {
    const el = canvas.current!;
    const colors = JSON.parse(key) as RGB[];
    const draw = () => {
      const [w, h] = [Math.ceil(el.parentElement!.clientWidth / CELL), Math.ceil(el.parentElement!.clientHeight / CELL)];
      if (!w || !h) return;
      Object.assign(el, { width: w, height: h });
      Object.assign(el.style, { width: `${w * CELL}px`, height: `${h * CELL}px` });
      const ctx = el.getContext('2d')!;
      const image = ctx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const c = colors[Math.min(colors.length - 1, Math.floor((x / Math.max(1, w - 1)) * (colors.length - 1) + bayer(x, y)))];
          image.data.set([...c, 255], (y * w + x) * 4);
        }
      }
      ctx.putImageData(image, 0, 0);
    };
    const size = new ResizeObserver(draw);
    size.observe(el.parentElement!);
    el.addEventListener('contextrestored', draw);
    return () => {
      size.disconnect();
      el.removeEventListener('contextrestored', draw);
    };
  }, [key]);
  return <canvas ref={canvas} className="blend" aria-hidden />;
}

const HUES = Array.from({ length: 13 }, (_, i) => fromHsv((i / 12) % 1, 1, 1));
const css = rgbToHex;

/** The colours in a row, and two ribbons for the one in hand: which hue, and how pale. */
export function Ribbons({ ink, done: after }: { ink: Ink; done(): void }) {
  const done = () => {
    colorTried();
    after();
  };
  const now = ink.active === null ? undefined : ink.slots[ink.active];
  const [h, s] = toHsv(now ?? [255, 0, 0]);
  // White has no hue, so taking one means wanting colour.
  const hue = useDrag((x) => ink.mix?.(fromHsv(Math.min(x, 0.999), s < 0.1 ? 1 : s, 1)), done);
  const pale = useDrag((x) => ink.mix?.(fromHsv(h, 1 - x, 1)), done);
  const nudge = (by: number, move: (by: number) => void) => (e: React.KeyboardEvent) => {
    const way = { ArrowLeft: -by, ArrowRight: by }[e.key];
    if (!way) return;
    e.preventDefault();
    move(way);
    done();
  };
  return (
    <div className="ribbons">
      <div className="slots">
        {ink.all && (
          <button type="button" aria-label="All colours" aria-pressed={ink.active === null} onClick={ink.all}>
            <Blend of={HUES} />
          </button>
        )}
        {ink.slots.map((c, i) => (
          <button key={i} type="button" aria-label={css(c)} aria-pressed={i === ink.active} style={{ background: css(c) }} onClick={() => (colorTried(), ink.pick(i))} />
        ))}
      </div>
      {ink.mix && now && (
        <>
          <div className="ribbon" role="slider" tabIndex={0} aria-label="Hue" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h * 360)} style={{ '--x': h, '--c': css(fromHsv(h, 1, 1)) } as CSSProperties} onKeyDown={nudge(1 / 72, (by) => ink.mix!(fromHsv((h + by + 1) % 1, s, 1)))} {...hue}>
            <Blend of={HUES} />
          </div>
          <div className="ribbon" role="slider" tabIndex={0} aria-label="Paleness" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((1 - s) * 100)} style={{ '--x': 1 - s, '--c': css(now) } as CSSProperties} onKeyDown={nudge(1 / 20, (by) => ink.mix!(fromHsv(h, clamp(s - by, 0, 1), 1)))} {...pale}>
            <Blend of={[0, 0.25, 0.5, 0.75, 1].map((p) => fromHsv(h, 1 - p, 1))} />
          </div>
          <HexInput value={now} onChange={(c) => (ink.mix!(c), done())} />
        </>
      )}
    </div>
  );
}
