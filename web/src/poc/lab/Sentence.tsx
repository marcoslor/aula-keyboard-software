'use client';

import { useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { rgbToHex } from '@/ui/color';
import { useStore } from '@/state/store';
import { MakeRoom } from './Frame';
import { inkOf, useLamps, type Dial, type Lamp } from './lamps';
import { Dots, NAMED, Pick, Sections, nameOf } from './parts';

/** Four: what the keyboard does, in plain words. Every word that can be another one is underlined. */
export function Sentence() {
  const lamps = useLamps();
  const { mode } = useStore();
  const looks = lamps.at(-1)!;
  return (
    <div className="sentence">
      <Sections />
      {mode === 'light' && (
        <div className="says-it">
          {lamps.slice(0, -1).map((l) => (
            <Line key={l.id} lamp={l} />
          ))}
          <div className="line or">
            Or start from <Blank word="a scene" list={(close) => <Choices lamp={looks} close={close} />} />.
          </div>
        </div>
      )}
    </div>
  );
}

const PACE: Record<string, string> = { Slowest: 'very slowly', Slow: 'slowly', Medium: 'steadily', Fast: 'fast', Fastest: 'very fast' };
const GLOW: Record<string, string> = { Low: 'dim light', Medium: 'soft light', High: 'bright light', Full: 'full light' };

function Line({ lamp }: { lamp: Lamp }) {
  const { ink, speed, bright, lit } = lamp;
  const hex = ink && inkOf(ink);
  return (
    <div className="line">
      {lamp.name} {lit ? 'show' : 'are'}
      {lamp.name.endsWith('strip') ? (lit ? 's ' : '') : ' '}
      <Blank after={!lit ? '.' : ink ? '' : ','} word={lit ? lamp.now : 'off'} art={lit ? lamp.art : undefined} list={(close) => <Choices lamp={lamp} close={close} />} />
      {lit && ink && (
        <>
          {' '}
          in{' '}
          <Blank
            after=","
            word={hex ? nameOf(ink.slots[ink.active!]) : 'every colour'}
            color={hex ?? 'every'}
            list={(close) => (
              <div className="names">
                {ink.all && (
                  <button type="button" aria-pressed={!hex} onClick={() => (ink.all!(), close())}>
                    <i className="every" />
                    every colour
                  </button>
                )}
                {(ink.mix ? NAMED : ink.slots.map((c) => [nameOf(c), c] as const)).map(([name, c], i) => (
                  <button key={name} type="button" aria-pressed={!!hex && nameOf(ink.slots[ink.active!]) === name} onClick={() => (ink.mix ? ink.mix(c) : ink.pick(i), lamp.done(), close())}>
                    <i style={{ background: rgbToHex(c) }} />
                    {name}
                  </button>
                ))}
              </div>
            )}
          />
        </>
      )}
      {lit && speed && (
        <>
          {' '}
          <Blank after={bright ? ',' : '.'} word={PACE[speed.names[speed.value]]} list={(close) => <Stops dial={speed} names={PACE} close={close} />} />
        </>
      )}
      {lit && bright && (
        <>
          {' '}
          in <Blank after="." word={GLOW[bright.names[bright.value]] ?? bright.names[bright.value]} list={(close) => <Stops dial={bright} names={GLOW} close={close} />} />
        </>
      )}
    </div>
  );
}

function Stops({ dial, names, close }: { dial: Dial; names: Record<string, string>; close(): void }) {
  return (
    <div className="names">
      {dial.names.map((n, i) => (
        <button key={n} type="button" aria-pressed={i === dial.value} onClick={() => (dial.set(i), close())}>
          {names[n] ?? n.toLowerCase()}
        </button>
      )).reverse()}
    </div>
  );
}

function Choices({ lamp, close }: { lamp: Lamp; close(): void }) {
  return (
    <div className="names wide">
      {lamp.off && (
        <button type="button" aria-pressed={!lamp.lit} onClick={() => (lamp.off!(), close())}>
          off
        </button>
      )}
      {lamp.groups.map((g, n) => (
        <div key={g.name}>
          {n > 0 && <h3>{g.name}</h3>}
          {g.choices.map((c) => (
            <Pick key={c.id} choice={c} onPicked={close}>
              {c.name}
              <Dots>{c.art}</Dots>
            </Pick>
          ))}
        </div>
      ))}
    </div>
  );
}

/** A word in the sentence, and what else it could be. */
function Blank({ word, art, color, list, after }: { word: string; after?: string; art?: ReactNode; color?: string; list: (close: () => void) => ReactNode }) {
  const [at, setAt] = useState<number | null>(null);
  const room = useContext(MakeRoom);
  const button = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (at === null) return;
    room(300);
    const el = box.current!;
    // Beside the word, and never past the window's edge.
    const { height } = el.getBoundingClientRect();
    el.style.top = `${Math.max(12, Math.min(at - 30, innerHeight - height - 12))}px`;
    el.querySelector<HTMLElement>('[aria-pressed=true]')?.scrollIntoView({ block: 'center' });
    const away = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !el.contains(e.target as Node) && !button.current!.contains(e.target as Node)) setAt(null);
    };
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', away);
    return () => {
      room(0);
      window.removeEventListener('pointerdown', away);
      window.removeEventListener('keydown', away);
    };
  }, [at, room]);
  return (
    <span className="held">
      <button
        ref={button}
        type="button"
        className="blank"
        aria-expanded={at !== null}
        data-every={color === 'every' || undefined}
        style={color && color !== 'every' ? ({ '--line': color } as CSSProperties) : undefined}
        onClick={() => {
          const r = button.current!.getClientRects()[0];
          setAt(at === null ? r.top + r.height / 2 : null);
        }}
      >
        {word}
        {art}
      </button>
      {after}
      {at !== null && (
        <div ref={box} className="blank-list">
          {list(() => setAt(null))}
        </div>
      )}
    </span>
  );
}
