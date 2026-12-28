'use client';

import { Fragment, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { EFFECT_PER_KEY } from '@/lib/hid/protocol';
import { useStore } from '@/state/store';
import type { View } from '@/scene/board-scene';
import { lead } from './Board';
import { Icon } from './Icon';
import { MatchOffer } from './MatchOffer';
import { MatchPanel } from './MatchPanel';
import { Large } from './Preview';
import { BoardList, BoardViews } from './BoardList';
import { KeysList, Layers } from './KeysList';
import { useLamps, type Choice, type Lamp, type LampId } from './lamps';
import { MacroList, MacroNames } from './MacrosList';
import { Dots, Pick, Ribbons, Sections, Steps, openLamp } from './parts';
import { Room } from './Room';
import { Art, OwnRow } from './Row';
import { REST, Swipes } from './swipe';

/** How far the keyboard goes along with a swipe before it's enough for a step. */
const GIVE = 0.4;
/** Fingers on a trackpad spread by far fewer pixels than they swipe. */
const PINCH = 7;

/** Where the list fades out, in pixels, so an open entry stops short of it. */
const EDGE = 36;

/** What goes beside the keyboard for the section that's open. */
export function List({ colors, stage }: { colors: readonly string[]; stage: RefObject<HTMLElement | null> }) {
  const { mode, matching, boardView } = useStore();
  return (
    <>
      <Sections />
      {matching ? (
        <div className="column">
          <div className="list pane matching">
            <MatchPanel />
          </div>
        </div>
      ) : mode === 'light' ? (
        <Lights colors={colors} stage={stage} />
      ) : mode === 'keys' ? (
        <>
          <Layers />
          <div className="column"><KeysList colors={colors} /></div>
        </>
      ) : mode === 'macros' ? (
        <>
          <MacroNames />
          <div className="column"><MacroList /></div>
        </>
      ) : (
        <>
          <BoardViews />
          <div className="column"><BoardList key={boardView} /></div>
        </>
      )}
    </>
  );
}

/** Swiping or pinching on the keyboard, or turning the wheel over it, goes from light to light. */
function useSwipes(stage: RefObject<HTMLElement | null>, there: readonly LampId[], lamp: LampId) {
  const now = useRef({ there, lamp });
  useEffect(() => {
    now.current = { there, lamp };
  });
  useEffect(() => {
    const el = stage.current!;
    const [swipes, pinches] = [new Swipes(), new Swipes()];
    let resting = 0;
    const roll = (e: WheelEvent) => {
      if ((e.target as Element).closest('.column, .lamps, .picker, [popover]') || useStore.getState().saving) return;
      // Or the browser goes back a page, or makes everything bigger.
      e.preventDefault();
      const { there, lamp } = now.current;
      const from = Math.max(0, there.indexOf(lamp));
      const pinch = e.ctrlKey;
      const along = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? 'X' : 'Y';
      const by = e[`delta${along}`] * (e.deltaMode ? 30 : 1) * (pinch ? -PINCH : 1);
      // A mouse's wheel turns in clicks of 120. On a Mac they're only a few pixels each.
      const notch = !pinch && Math.abs((e as unknown as { wheelDeltaX: number; wheelDeltaY: number })[`wheelDelta${along}`]) % 120 === 0;
      const { at, step } = (pinch ? pinches : swipes).feed(by, e.timeStamp, notch);
      // Pinching close goes back to the whole keyboard, wherever one is.
      const to = (way: number) => (pinch ? (way < 0 ? there[0] : from ? undefined : there[1]) : there[from + way]);
      clearTimeout(resting);
      if (step) {
        lead(null);
        const next = to(step);
        if (next && next !== lamp) openLamp(next);
        return;
      }
      const next = at ? to(Math.sign(at)) : undefined;
      lead(next && next !== lamp ? (next === 'keys' ? 'light' : (next as View)) : null, Math.abs(at) * GIVE);
      resting = window.setTimeout(() => (swipes.start(), pinches.start(), lead(null)), REST);
    };
    el.addEventListener('wheel', roll, { passive: false });
    return () => {
      el.removeEventListener('wheel', roll);
      clearTimeout(resting);
      lead(null);
    };
  }, [stage]);
}

/** Which light, and what there is for it. Every light has its own list, and scrolling one stays in it. */
function Lights({ colors, stage }: { colors: readonly string[]; stage: RefObject<HTMLElement | null> }) {
  const lamps = useLamps();
  const { zone, live, draft, set } = useStore();
  const lamp = lamps.find((l) => l.id === zone) ?? lamps[0];

  // Whenever paint is on the keys, they can be painted.
  const painted = !live && draft.config.effect === EFFECT_PER_KEY;
  useEffect(() => {
    if (lamp.id === 'keys' && zone !== (painted ? 'paint' : 'keys')) set({ zone: painted ? 'paint' : 'keys' });
  }, [lamp.id, zone, painted, set]);

  useSwipes(
    stage,
    lamps.filter((l) => l.id !== 'looks').map((l) => l.id),
    lamp.id,
  );

  return (
    <>
      <div className="lamps" role="group" aria-label="Lights">
        {lamps.map((l) => (
          <button key={l.id} type="button" aria-pressed={l === lamp} onClick={() => openLamp(l.id)}>
            {l.name}
            <small>{l.now}</small>
          </button>
        ))}
        {lamps
          .filter((l) => l.make && l !== lamp && !live && !l.groups.some((g) => g.choices.some((c) => c.on)))
          .map((l) => (
            <button key={`make-${l.id}`} type="button" className="add" onClick={() => (openLamp(l.id), l.make!.act())}>
              <Icon name="plus" size={16} />
              Save as a scene
            </button>
          ))}
      </div>
      <LampList key={lamp.id} lamp={lamp} colors={colors} />
    </>
  );
}

/** The keys have so much to choose from that each kind gets a list. Opening one changes nothing. */
function LampList({ lamp, colors }: { lamp: Lamp; colors: readonly string[] }) {
  const kinds = lamp.id === 'keys' ? lamp.groups.map((g) => g.name) : [];
  const chosen = lamp.groups.find((g) => g.choices.some((c) => c.on));
  const at = chosen?.choices.find((c) => c.on)?.id;
  /** The kind opened by hand, until something else is chosen. */
  const [opened, setOpened] = useState<{ kind: string; at?: string } | null>(null);
  const kind = opened?.at === at && opened ? opened.kind : (chosen?.name ?? kinds[0]);
  const list = useRef<HTMLDivElement>(null);

  // It opens at what's chosen.
  useLayoutEffect(() => {
    const el = list.current!;
    const on = el.querySelector<HTMLElement>('.entry[data-on]');
    el.scrollTop = on && on.offsetTop + on.offsetHeight > el.clientHeight ? on.offsetTop - el.clientHeight * 0.25 : 0;
  }, [kind]);

  return (
    <div className="column">
      {kinds.length > 0 && (
        <div className="kinds" role="group" aria-label="Kind">
          {kinds.map((k) => (
            <button key={k} type="button" aria-pressed={k === kind} onClick={() => setOpened({ kind: k, at })}>
              {k}
            </button>
          ))}
        </div>
      )}
      <div className="list" ref={list} aria-label={lamp.name} role="group">
        <Entries lamp={kinds.length ? { ...lamp, groups: lamp.groups.filter((g) => g.name === kind) } : lamp} colors={colors} />
      </div>
    </div>
  );
}

function Make({ name, act }: { name: string; act(): void }) {
  return (
    <button type="button" className="row add" onClick={act}>
      <Icon name="plus" />
      {name}
    </button>
  );
}

function Entries({ lamp, colors }: { lamp: Lamp; colors: readonly string[] }) {
  return (
    <div className="entries">
      {lamp.off && (
        <button type="button" className="row" aria-pressed={!lamp.lit} onClick={lamp.off}>
          Off
        </button>
      )}
      {lamp.make && <Make {...lamp.make} />}
      {lamp.groups.map((g, n) => (
        <Fragment key={g.name}>
          {(n > 0 || lamp.make) && <h2>{g.name}</h2>}
          {g.make && <Make {...g.make} />}
          {g.choices.map((c) => (
            <Entry key={c.id} choice={c} lamp={lamp} colors={colors} />
          ))}
        </Fragment>
      ))}
    </div>
  );
}

/** What's chosen opens where it stands, with everything there is to set about it. */
function Entry({ choice: c, lamp, colors }: { choice: Choice; lamp: Lamp; colors: readonly string[] }) {
  const box = useRef<HTMLDivElement>(null);
  const was = useRef(c.on);
  // What opens near the end of the list comes into view, once it has its size.
  useEffect(() => {
    const opened = c.on && !was.current;
    was.current = c.on;
    if (!opened) return;
    const later = setTimeout(() => {
      const el = box.current?.closest('.list');
      if (!el) return;
      // Only the list. `scrollIntoView` would move the page around it too.
      const [entry, list] = [box.current!.getBoundingClientRect(), el.getBoundingClientRect()];
      const [over, under] = [list.top + EDGE - entry.top, entry.bottom - (list.bottom - EDGE)];
      if (over > 0 || under > 0) el.scrollBy({ top: over > 0 ? -over : Math.min(under, -over), behavior: 'smooth' });
    }, 300);
    return () => clearTimeout(later);
  }, [c.on]);
  return (
    <div ref={box} className="entry" data-on={c.on || undefined}>
      {c.on && <Room colors={colors} />}
      <Large value={c.on}>
        <OwnRow own={c.own} art={<Art art={c.art} parts={c.parts} />}>
          <Pick choice={c}>
            <span>{c.name}</span>
            <Art art={c.art} parts={c.parts} />
          </Pick>
        </OwnRow>
      </Large>
      {c.on && c.parts && (
        <div className="parts">
          {c.parts.map((p) => (
            <button key={p.id} type="button" onClick={() => openLamp(p.id)}>
              <span>{p.name}</span>
              <strong>{p.now}</strong>
              {p.art && <Dots>{p.art}</Dots>}
            </button>
          ))}
        </div>
      )}
      {c.on && (lamp.bright || lamp.ink || c.body) && (
        <div className="entry-body">
          <div>
            {(lamp.bright || lamp.speed) && (
              <div className="pair">
                {lamp.bright && <Steps label="Brightness" dial={lamp.bright} done={lamp.done} />}
                {lamp.speed && <Steps label="Speed" dial={lamp.speed} done={lamp.done} flow={1 + lamp.speed.value * 2.4} />}
              </div>
            )}
            {lamp.flip && (
              <button type="button" className="plain" onClick={lamp.flip}>
                Reverse direction
              </button>
            )}
          </div>
          {c.body}
          {lamp.ink && <Ribbons ink={lamp.ink} done={lamp.done} />}
          {(lamp.ink || c.id.startsWith('p')) && <MatchOffer />}
        </div>
      )}
    </div>
  );
}
