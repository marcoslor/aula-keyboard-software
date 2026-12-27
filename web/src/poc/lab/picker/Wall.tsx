'use client';

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COLORWAYS, colorwaysOf, type ColorwayId } from '@/lib/colorways';
import type { Model } from '@/lib/models';
import { useStore } from '@/state/store';
import { BoardShape } from '@/ui/BoardShape';
import { choose, closePicker, usePicking, useThere } from './state';

/** The case around the keys, as `BoardShape` draws it, in key units. */
const RIM = 0.9;
const GAP = 1.1;
/** Around all of it, in pixels, for the outline of the chosen one. */
const EDGE = 20;
/** Room between two lines. */
const LEAD = 1.5;

interface Spot {
  model: Model;
  id: ColorwayId | null;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Sets names and keyboards like words in a paragraph, all to one scale. `u` is the width of a key. */
function set(models: readonly Model[], width: number, u: number): { spots: Spot[]; height: number } {
  const spots: Spot[] = [];
  let [x, y, line] = [0, 0, 0];
  for (const model of models) {
    const [w, h] = [(model.width + RIM) * u, (model.height + RIM) * u];
    const name = (model.name.length * 1.5 + 1.3) * u;
    colorwaysOf(model).forEach(({ id }, i) => {
      // A name stays with the first of its keyboards.
      const needs = w + (i ? 0 : name);
      if (x && x + needs > width) [x, y, line] = [0, y + line + LEAD * u, 0];
      line = Math.max(line, h);
      if (!i) {
        spots.push({ model, id: null, x, y, w: name, h });
        x += name;
      }
      spots.push({ model, id, x, y, w, h });
      x += w + GAP * u;
    });
    x += GAP * u;
  }
  return { spots, height: y + line };
}

/** Every keyboard in every colour, as large as they can all be at once. */
export function Wall() {
  const { model, colorway } = useStore();
  const { peek } = usePicking();
  const { models } = useThere();
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const [at, setAt] = useState<Spot | null>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setSize([el.clientWidth - EDGE * 2, el.clientHeight - EDGE * 2]);
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    measure();
    return () => watch.disconnect();
  }, []);

  const { spots, u, height } = useMemo(() => {
    if (!size) return { spots: [], u: 0, height: 0 };
    // Below this they can't be told apart, and it scrolls.
    let [low, high] = [4.6, 26];
    for (let i = 0; i < 14; i++) {
      const u = (low + high) / 2;
      if (set(models, size[0], u).height > size[1]) high = u;
      else low = u;
    }
    return { ...set(models, size[0], low), u: low };
  }, [models, size]);

  const point = (spot: Spot | null) => {
    setAt(spot);
    usePicking.setState({ peek: spot?.id ?? null });
  };
  const named = at ?? spots.find((s) => s.model.id === model && s.id === colorway);
  return (
    <>
      <p className="pick-name" aria-hidden>
        <strong>{named?.model.name}</strong> {COLORWAYS[peek ?? colorway].name}
      </p>
      <div ref={box} className="wall">
        <div style={{ height }} onPointerLeave={() => point(null)}>
          {spots.map((s) => {
            const place = { left: s.x, top: s.y, width: s.w, height: s.h };
            if (!s.id) {
              return (
                <h2 key={s.model.id} style={{ ...place, fontSize: u * 2.7 }}>
                  {s.model.name}
                </h2>
              );
            }
            const id = s.id;
            const [w, h] = size!;
            return (
              <button
                key={s.model.id + id}
                type="button"
                aria-label={`${s.model.name}, ${COLORWAYS[id].name}`}
                aria-pressed={s.model.id === model && id === colorway}
                // It grows away from the edges, so that all of it stays in view.
                style={{ ...place, transformOrigin: `${(s.x / Math.max(1, w - s.w)) * 100}% ${(s.y / Math.max(1, Math.max(h, height) - s.h)) * 100}%` }}
                onPointerEnter={(e) => e.pointerType !== 'touch' && point(s)}
                onFocus={(e) => e.currentTarget.matches(':focus-visible') && point(s)}
                onClick={() => (choose(s.model.id, id), closePicker(true))}
              >
                <BoardShape model={s.model} colorway={COLORWAYS[id]} />
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
