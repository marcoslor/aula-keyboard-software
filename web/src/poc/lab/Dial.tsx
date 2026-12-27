'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { clamp } from '@/lib/hid/protocol';
import { useStore } from '@/state/store';
import { allOf, useLamps, type Lamp } from './lamps';
import { Column, Fader, Sections, openLamp } from './parts';

/** Two: names on a wheel as tall as the window. Turning it plays each on the board, and stopping chooses it. */
export function Dial() {
  const lamps = useLamps();
  const { zone, mode } = useStore();
  const lamp = lamps.find((l) => l.id === zone) ?? lamps[0];
  return (
    <>
      {mode === 'light' && <Wheel key={lamp.id} lamp={lamp} />}
      <div className="dial-nav">
        <Sections />
        {mode === 'light' && (
          <div className="dial-lamps" role="group" aria-label="Lights">
            {lamps.map((l) => (
              <button key={l.id} type="button" aria-pressed={l === lamp} onClick={() => openLamp(l.id)}>
                {l.name}
              </button>
            ))}
          </div>
        )}
      </div>
      {mode === 'light' && (
        <div className="faders">
          {lamp.ink && <Column ink={lamp.ink} done={lamp.done} />}
          {lamp.speed && <Fader label="Speed" dial={lamp.speed} done={lamp.done} />}
          {lamp.bright && <Fader label="Light" dial={lamp.bright} done={lamp.done} art={lamp.art} />}
        </div>
      )}
    </>
  );
}

/** Milliseconds the wheel has to rest before it counts. */
const SETTLE = 420;
/** Pixels of scrolling to the next name. */
const NOTCH = 46;

/** Each name is a little smaller than the one before it, and they fill the window from top to bottom. */
const sizeOf = (far: number) => (far ? 0.52 * 0.94 ** (far - 1) : 1);
const placeOf = (far: number) => (far ? 66 + Array.from({ length: far - 1 }, (_, i) => 40 * (sizeOf(i + 1) + sizeOf(i + 2)) * 1.16).reduce((a, b) => a + b, 0) : 0);

function Wheel({ lamp }: { lamp: Lamp }) {
  const names = [...(lamp.off ? [{ id: 'off', name: 'Off', on: !lamp.lit, pick: lamp.off, sample: undefined }] : []), ...allOf(lamp)];
  const chosen = Math.max(0, names.findIndex((n) => n.on));
  const [turned, setTurned] = useState<number | null>(null);
  const at = turned ?? chosen;
  const box = useRef<HTMLDivElement>(null);
  const timer = useRef(0);
  const slack = useRef(0);

  const turn = (to: number) => {
    const i = clamp(to, 0, names.length - 1);
    if (i === at) return;
    setTurned(i);
    const it = names[i].sample?.() ?? null;
    const { set } = useStore.getState();
    set({ trying: it && !('show' in it) ? it : null, tryingLive: it && 'show' in it ? it : null });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      set({ trying: null, tryingLive: null });
      names[i].pick();
      setTurned(null);
    }, SETTLE);
  };
  const latest = useRef({ turn, at });
  useEffect(() => {
    latest.current = { turn, at };
  });
  useEffect(() => {
    const el = box.current!;
    // React listens passively, and the page mustn't move along.
    const roll = (e: WheelEvent) => {
      e.preventDefault();
      slack.current += e.deltaY;
      const by = Math.trunc(slack.current / NOTCH);
      if (!by) return;
      slack.current -= by * NOTCH;
      latest.current.turn(latest.current.at + Math.sign(by));
    };
    el.addEventListener('wheel', roll, { passive: false });
    return () => {
      el.removeEventListener('wheel', roll);
      clearTimeout(timer.current);
      useStore.getState().set({ trying: null, tryingLive: null });
    };
  }, []);

  return (
    <div
      ref={box}
      className="wheel"
      role="listbox"
      tabIndex={0}
      aria-label={lamp.name}
      aria-activedescendant={`wheel-${names[at].id}`}
      onKeyDown={(e) => {
        const by = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 }[e.key];
        if (!by) return;
        e.preventDefault();
        turn(at + by);
      }}
    >
      {names.map((n, i) => {
        const d = i - at;
        const far = Math.abs(d);
        return (
          <button key={n.id} id={`wheel-${n.id}`} type="button" role="option" tabIndex={-1} aria-selected={!d} onClick={() => turn(i)} style={{ '--y': `${Math.sign(d) * placeOf(far)}px`, '--s': sizeOf(far), '--o': far ? 0.95 * 0.92 ** (far - 1) : 1 } as CSSProperties}>
            {n.name}
          </button>
        );
      })}
    </div>
  );
}
