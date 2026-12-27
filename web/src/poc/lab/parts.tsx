'use client';

import { useRef, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { clamp, type RGB } from '@/lib/hid/protocol';
import { MODES, useStore, type Zone } from '@/state/store';
import { fromHsv, rgbToHex, toHsv } from '@/ui/color';
import { useTry } from '@/ui/trying';
import type { Choice, Dial, Ink, LampId } from './lamps';

export const openLamp = (zone: LampId) => useStore.getState().set({ zone: zone as Zone, coloring: false, trying: null, tryingLive: null });

/** A choice that plays on the board while pointed at. */
export function Pick({ choice, className, children, onPicked }: { choice: Choice; className?: string; children: ReactNode; onPicked?: () => void }) {
  const { stop, ...hover } = useTry(choice.sample);
  return (
    <button type="button" className={className} aria-pressed={choice.on} onClick={() => (stop(), choice.pick(), onPicked?.())} {...hover}>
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

/** Drags inside a box, as shares of its width and height from the bottom left. */
export function useDrag(move: (x: number, y: number) => void, done?: () => void) {
  const held = useRef(false);
  const at = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    move(clamp((e.clientX - r.left) / r.width, 0, 1), clamp((r.bottom - e.clientY) / r.height, 0, 1));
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

/** A tall fader. All the way down is off, so nothing else has to be a switch. */
export function Fader({ label, dial, done, art }: { label: string; dial: Dial; done(): void; art?: ReactNode }) {
  const last = dial.names.length - 1;
  const drag = useDrag((_, y) => {
    const v = Math.round(y * last);
    if (v !== dial.value) dial.set(v);
  }, done);
  return (
    <div className="fader" style={{ '--at': dial.value / last } as CSSProperties}>
      <div
        className="fader-track"
        data-art={(art && dial.value > 0) || undefined}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-orientation="vertical"
        aria-valuemin={0}
        aria-valuemax={last}
        aria-valuenow={dial.value}
        aria-valuetext={dial.names[dial.value]}
        onKeyDown={(e) => {
          const by = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
          if (!by) return;
          e.preventDefault();
          e.stopPropagation();
          dial.set(clamp(dial.value + by, 0, last));
          done();
        }}
        {...drag}
      >
        {dial.value > 0 && art}
      </div>
      <span>{label}</span>
      <strong>{dial.names[dial.value]}</strong>
    </div>
  );
}

/** Steps side by side, to press or drag along. */
export function Steps({ label, dial, done }: { label: string; dial: Dial; done(): void }) {
  const last = dial.names.length - 1;
  const first = dial.names[0] === 'Off' ? 1 : 0;
  const count = last - first + 1;
  const drag = useDrag((x) => {
    const v = first + Math.min(count - 1, Math.floor(x * count));
    if (v !== dial.value) dial.set(v);
  }, done);
  return (
    <div className="steps">
      <span>{label}</span>
      <strong>{dial.names[dial.value]}</strong>
      <div role="group" aria-label={label} {...drag}>
        {Array.from({ length: count }, (_, i) => (
          <button key={i} type="button" aria-label={dial.names[i + first]} data-on={i + first <= dial.value || undefined} onClick={() => dial.set(i + first)} />
        ))}
      </div>
    </div>
  );
}

const shadeOf = (c: RGB | undefined) => {
  const [h, s] = toHsv(c ?? [255, 0, 0]);
  return { h, s };
};
const css = (c: RGB) => rgbToHex(c);

/** 1. The colours in a row, and two ribbons for the one in hand: which hue, and how pale. */
export function Ribbons({ ink, done }: { ink: Ink; done(): void }) {
  const now = ink.active === null ? undefined : ink.slots[ink.active];
  const { h, s } = shadeOf(now);
  const hue = useDrag((x) => ink.mix?.(fromHsv(Math.min(x, 0.999), Math.max(s, 0.15), 1)), done);
  const pale = useDrag((x) => ink.mix?.(fromHsv(h, 1 - x, 1)), done);
  return (
    <div className="ribbons">
      <div className="slots">
        {ink.all && <button type="button" className="slot-all" aria-label="All colours" aria-pressed={ink.active === null} onClick={ink.all} />}
        {ink.slots.map((c, i) => (
          <button key={i} type="button" aria-label={css(c)} aria-pressed={i === ink.active} style={{ background: css(c) }} onClick={() => ink.pick(i)} />
        ))}
      </div>
      {ink.mix && now && (
        <>
          <div className="ribbon hue" style={{ '--x': h, '--c': css(fromHsv(h, 1, 1)) } as CSSProperties} {...hue} />
          <div className="ribbon" style={{ '--x': 1 - s, '--c': css(now), background: `linear-gradient(90deg, ${css(fromHsv(h, 1, 1))}, #fff)` } as CSSProperties} {...pale} />
        </>
      )}
    </div>
  );
}

/** 2. One tall column with every colour. Up and down for the hue, across for how pale. */
export function Column({ ink, done }: { ink: Ink; done(): void }) {
  const now = ink.active === null ? undefined : ink.slots[ink.active];
  const { h, s } = shadeOf(now);
  const drag = useDrag((x, y) => {
    if (ink.mix) return ink.mix(fromHsv(Math.min(1 - y, 0.999), x, 1));
    ink.pick(Math.min(ink.slots.length - 1, Math.floor((1 - y) * ink.slots.length)));
  }, done);
  return (
    <div className="fader column">
      <div
        className="fader-track"
        data-fixed={!ink.mix || undefined}
        style={{ '--x': s, '--y': ink.mix ? h : ((ink.active ?? 0) + 0.5) / ink.slots.length, '--c': now && css(now), ...(!ink.mix && { background: `linear-gradient(${ink.slots.map((c, i) => `${css(c)} ${(i / ink.slots.length) * 100}% ${((i + 1) / ink.slots.length) * 100}%`).join(', ')})` }) } as CSSProperties}
        {...drag}
      >
        {now && <i />}
      </div>
      <span>Colour</span>
      {ink.all ? (
        <button type="button" aria-pressed={ink.active === null} onClick={ink.all}>
          All
        </button>
      ) : (
        <strong>&nbsp;</strong>
      )}
    </div>
  );
}

const HUES = [0, 0.04, 0.09, 0.15, 0.28, 0.4, 0.5, 0.57, 0.66, 0.75, 0.84, 0.93];
const CHART: RGB[] = [1, 0.7, 0.4].flatMap((s) => HUES.map((h) => fromHsv(h, s, 1)));
const far = (a: RGB, b: RGB) => a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0);

/** 3. A chart, as for paint: every colour one press away, nothing to drag. */
export function Chart({ ink }: { ink: Ink }) {
  const now = ink.active === null ? null : ink.slots[ink.active];
  const colors = ink.mix ? CHART : ink.slots;
  const best = now && colors.reduce((a, b) => (far(b, now) < far(a, now) ? b : a));
  return (
    <div className="chart" data-few={!ink.mix || undefined}>
      {ink.all && (
        <button type="button" className="chart-all" aria-pressed={ink.active === null} onClick={ink.all}>
          All colours
        </button>
      )}
      <div>
        {colors.map((c, i) => (
          <button key={i} type="button" aria-label={css(c)} aria-pressed={c === best} style={{ background: css(c) }} onClick={() => (ink.mix ? ink.mix(c) : ink.pick(i))} />
        ))}
      </div>
    </div>
  );
}

/** 4. Colours by name. */
export const NAMED: readonly (readonly [string, RGB])[] = [
  ['red', [255, 0, 0]], ['coral', [255, 90, 60]], ['orange', [255, 120, 0]], ['amber', [255, 176, 0]], ['yellow', [255, 236, 0]], ['lime', [160, 255, 0]],
  ['green', [0, 255, 0]], ['mint', [90, 255, 170]], ['teal', [0, 255, 190]], ['cyan', [0, 255, 255]], ['sky', [70, 180, 255]], ['blue', [0, 0, 255]],
  ['indigo', [80, 50, 255]], ['violet', [150, 40, 255]], ['magenta', [255, 0, 255]], ['pink', [255, 80, 170]], ['rose', [255, 0, 90]], ['white', [255, 255, 255]],
];
export const nameOf = (c: RGB) => NAMED.reduce((a, b) => (far(b[1], c) < far(a[1], c) ? b : a))[0];
