'use client';

import { useEffect, useRef } from 'react';
import { COLORWAYS, colorwaysOf } from '@/lib/colorways';
import { MODELS } from '@/lib/models';
import { useStore } from '@/state/store';
import { BoardShape } from './BoardShape';
import { Icon } from './Icon';
import { Swipes } from './swipe';
import { choose, closePicker, useThere } from './picking';

/** How far to drag the keyboard for the next one, in pixels. */
const DRAG = 90;

/** What else has to do with the keyboard, and the way out. */
function Ends({ linked }: { linked: boolean }) {
  const { device, connect, room } = useStore();
  const lights = room === 'dim' ? 'Turn the room lights on' : 'Turn the room lights off';
  return (
    <div className="ends">
      {linked && (
        <button type="button" disabled={device.status === 'writing'} onClick={() => void connect()}>
          Connect another way
        </button>
      )}
      <button type="button" className="icon" aria-label={lights} title={lights} onClick={() => useStore.setState({ room: room === 'dim' ? 'lit' : 'dim' })}>
        <Icon name={room === 'dim' ? 'sun' : 'moon'} />
      </button>
      <button type="button" onClick={() => closePicker(false)}>
        Cancel
      </button>
      <button type="button" className="done" onClick={() => closePicker(true)}>
        Done
      </button>
    </div>
  );
}

/** Only the keyboard, and swipes: sideways for its colour, up and down for another one. */
export function KeyboardPicker() {
  const { model, colorway } = useStore();
  const { models, linked } = useThere();
  const pad = useRef<HTMLDivElement>(null);
  const colours = colorwaysOf(MODELS[model]);
  const go = useRef<(along: 'x' | 'y', way: number) => void>(() => {});
  useEffect(() => {
    go.current = (along, way) => {
      if (along === 'x') {
        const next = colours[colours.findIndex((c) => c.id === colorway) + way];
        if (next) choose(model, next.id);
      } else {
        const next = models[models.findIndex((m) => m.id === model) + way];
        if (next) choose(next.id);
      }
    };
  });

  useEffect(() => {
    const el = pad.current!;
    const swipes = { x: new Swipes(), y: new Swipes() };
    let from: { x: number; y: number } | null = null;
    const roll = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey) return;
      const along = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'x' : 'y';
      const by = (along === 'x' ? e.deltaX : e.deltaY) * (e.deltaMode ? 30 : 1);
      const old = e as unknown as { wheelDeltaX: number; wheelDeltaY: number };
      const { step } = swipes[along].feed(by, e.timeStamp, Math.abs(along === 'x' ? old.wheelDeltaX : old.wheelDeltaY) % 120 === 0);
      if (step) go.current(along, step);
    };
    const down = (e: PointerEvent) => {
      from = { x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!from) return;
      const [x, y] = [e.clientX - from.x, e.clientY - from.y];
      const along = Math.abs(x) > Math.abs(y) ? 'x' : 'y';
      const by = along === 'x' ? x : y;
      if (Math.abs(by) < DRAG) return;
      from = { x: e.clientX, y: e.clientY };
      go.current(along, -Math.sign(by));
    };
    const up = () => (from = null);
    const press = (e: KeyboardEvent) => {
      const way = ({ ArrowLeft: ['x', -1], ArrowRight: ['x', 1], ArrowUp: ['y', -1], ArrowDown: ['y', 1] } as const)[e.key as 'ArrowLeft'];
      if (!way) return;
      e.preventDefault();
      go.current(way[0], way[1]);
    };
    const gone = new AbortController();
    const { signal } = gone;
    el.addEventListener('wheel', roll, { passive: false, signal });
    el.addEventListener('pointerdown', down, { signal });
    el.addEventListener('pointermove', move, { signal });
    el.addEventListener('pointerup', up, { signal });
    el.addEventListener('pointercancel', up, { signal });
    window.addEventListener('keydown', press, { signal });
    return () => gone.abort();
  }, []);

  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const was = document.activeElement;
    box.current!.querySelector<HTMLElement>('.coats [aria-pressed=true]')?.focus({ preventScroll: true });
    const out = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closePicker(false);
    };
    window.addEventListener('keydown', out);
    return () => {
      window.removeEventListener('keydown', out);
      if (was instanceof HTMLElement) requestAnimationFrame(() => was.focus({ preventScroll: true }));
    };
  }, []);

  // Whatever is chosen comes to the middle.
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const on = row.current?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (on) row.current!.scrollTo({ left: on.offsetLeft + on.offsetWidth / 2 - row.current!.clientWidth / 2, behavior: 'smooth' });
  }, [model, colorway]);

  return (
    <div ref={box} className="picker" role="dialog" aria-label="Your keyboard">
      <div ref={pad} className="pad" />
      <div className="names" role="group" aria-label="Which keyboard">
        {linked ? (
          <strong>{MODELS[model].name}</strong>
        ) : (
          models.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === model} onClick={() => choose(m.id)}>
              {m.name}
            </button>
          ))
        )}
      </div>
      <div className="under">
        <p className="pick-name" aria-live="polite">{COLORWAYS[colorway].name}</p>
        <div ref={row} className="coats" role="group" aria-label="Colour">
          {colours.map((c) => (
            <button key={c.id} type="button" aria-label={c.name} aria-pressed={c.id === colorway} onClick={() => choose(model, c.id)}>
              <BoardShape model={MODELS[model]} colorway={c} />
            </button>
          ))}
        </div>
      </div>
      <Ends linked={linked} />
    </div>
  );
}
