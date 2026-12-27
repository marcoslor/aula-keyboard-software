'use client';

import { Fragment, useEffect, useRef, useState, type RefObject } from 'react';
import { EFFECT_PER_KEY } from '@/lib/hid/protocol';
import { useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { MatchOffer } from '@/ui/MatchOffer';
import { MatchPanel } from '@/ui/MatchPanel';
import { BoardList, BoardViews } from './BoardList';
import { KeysList, Layers } from './KeysList';
import { useLamps, type Choice, type Lamp, type LampId } from './lamps';
import { MacroList, MacroNames } from './MacrosList';
import { Dots, Pick, Ribbons, Sections, Steps, openLamp } from './parts';
import { Room } from './Room';
import { Art, OwnRow } from './Row';

/** Where the eye rests, as a share of the list's height. The light that's there is the one in view. */
const EYE = 0.38;
/** A jump has surely landed by then. */
const LANDED = 900;
/** How far to push the wheel over the keyboard to get to the next light. */
const PUSH = 40;
/** A pause this long ends a push. */
const REST = 180;
/** Until then it may still be speeding up, and after that it only coasts. */
const COAST = 650;
/** This many ready-made ones are in view before asking for all. */
const FEW = 6;

/** What goes beside the keyboard for the section that's open. */
export function List({ colors, stage }: { colors: readonly string[]; stage: RefObject<HTMLElement | null> }) {
  const { mode, matching, boardView } = useStore();
  return (
    <>
      <Sections />
      {matching ? (
        <div className="list pane matching">
          <MatchPanel />
        </div>
      ) : mode === 'light' ? (
        <Lights colors={colors} stage={stage} />
      ) : mode === 'keys' ? (
        <>
          <Layers />
          <KeysList colors={colors} />
        </>
      ) : mode === 'macros' ? (
        <>
          <MacroNames />
          <MacroList />
        </>
      ) : (
        <>
          <BoardViews />
          <BoardList key={boardView} />
        </>
      )}
    </>
  );
}

/** Turns the wheel over the keyboard into steps, one for each push however long it coasts. */
function useSteps(stage: RefObject<HTMLElement | null>, step: (by: 1 | -1) => void) {
  const act = useRef(step);
  useEffect(() => {
    act.current = step;
  });
  useEffect(() => {
    const el = stage.current!;
    let [sum, last, spentAt, low] = [0, 0, 0, Infinity];
    const roll = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target as Element).closest('.list, .lamps, [popover]')) return;
      const by = e.deltaY * (e.deltaMode ? 30 : 1);
      const now = e.timeStamp;
      if (now - last > REST && now - spentAt > COAST) [sum, spentAt] = [0, 0];
      last = now;
      if (spentAt) {
        // Coasting only slows down, so speeding up is another push.
        const again = now - spentAt > COAST && Math.abs(by) > low * 2 + 8;
        if (now - spentAt > COAST) low = Math.min(low, Math.abs(by));
        if (!again) return;
        [sum, spentAt] = [0, 0];
      }
      sum += by;
      if (Math.abs(sum) < PUSH) return;
      [spentAt, low] = [now, Infinity];
      act.current(sum > 0 ? 1 : -1);
    };
    el.addEventListener('wheel', roll, { passive: true });
    return () => el.removeEventListener('wheel', roll);
  }, [stage]);
}

/**
 * Which light, and one list with all of them. Scrolling on from one light gets
 * to the next, and the keyboard turns to it. What's chosen opens where it stands.
 */
function Lights({ colors, stage }: { colors: readonly string[]; stage: RefObject<HTMLElement | null> }) {
  const lamps = useLamps();
  const { zone, live, draft, set } = useStore();
  const lamp = lamps.find((l) => l.id === zone) ?? lamps[0];
  const list = useRef<HTMLDivElement>(null);
  /** The light that scrolling got to. Any other was asked for elsewhere, so the list has to go there. */
  const reached = useRef<LampId>('keys');
  const jumping = useRef(0);
  /** The keyboard was scrolled, so the list just changes over. */
  const fromBoard = useRef(false);

  // Whenever paint is on the keys, they can be painted.
  const painted = !live && draft.config.effect === EFFECT_PER_KEY;
  useEffect(() => {
    if (lamp.id === 'keys' && zone !== (painted ? 'paint' : 'keys')) set({ zone: painted ? 'paint' : 'keys' });
  }, [lamp.id, zone, painted, set]);

  useEffect(() => {
    const el = list.current!;
    const quiet = fromBoard.current;
    fromBoard.current = false;
    if (reached.current === lamp.id) return;
    reached.current = lamp.id;
    clearTimeout(jumping.current);
    jumping.current = window.setTimeout(() => (jumping.current = 0), quiet ? 120 : LANDED);
    const to = el.querySelector<HTMLElement>(`[data-lamp=${lamp.id}]`)!;
    el.scrollTo({ top: lamp.id === 'keys' ? 0 : to.offsetTop - 24, behavior: quiet ? 'instant' : 'smooth' });
  }, [lamp.id]);

  // Over the keyboard, the wheel goes from light to light on the keyboard itself.
  useSteps(stage, (by) => {
    const there = lamps.filter((l) => l.id !== 'looks');
    const next = there[Math.max(0, there.indexOf(lamp)) + by];
    if (!next) return;
    fromBoard.current = true;
    openLamp(next.id);
  });

  const look = () => {
    const el = list.current!;
    if (jumping.current) return;
    const sections = [...el.querySelectorAll<HTMLElement>('[data-lamp]')];
    const end = el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
    const at = end ? sections.at(-1) : sections.findLast((s) => s.offsetTop <= el.scrollTop + el.clientHeight * EYE);
    const id = (at ?? sections[0]).dataset.lamp as LampId;
    if (id === reached.current) return;
    reached.current = id;
    openLamp(id);
  };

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
      <div className="list" ref={list} onScroll={look}>
        {lamps.map((l) => (
          <section key={l.id} data-lamp={l.id} aria-label={l.name}>
            {l.id !== 'keys' && <h2 className="lamp-name">{l.name}</h2>}
            <Entries lamp={l} colors={colors} />
          </section>
        ))}
      </div>
    </>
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
          <Group choices={g.choices} few={g.name === 'Painted'} lamp={lamp} colors={colors} />
        </Fragment>
      ))}
    </div>
  );
}

function Group({ choices, few, lamp, colors }: { choices: readonly Choice[]; few: boolean; lamp: Lamp; colors: readonly string[] }) {
  const [all, setAll] = useState(false);
  const own = choices.filter((c) => c.own).length;
  const shown = all || !few ? choices : choices.filter((c, i) => c.on || i < own + FEW);
  return (
    <>
      {shown.map((c) => (
        <Entry key={c.id} choice={c} lamp={lamp} colors={colors} />
      ))}
      {shown.length < choices.length && (
        <button type="button" className="row add" onClick={() => setAll(true)}>
          <Icon name="down" />
          Show all {choices.length}
        </button>
      )}
    </>
  );
}

/** What's chosen opens where it stands, with everything there is to set about it. */
function Entry({ choice: c, lamp, colors }: { choice: Choice; lamp: Lamp; colors: readonly string[] }) {
  return (
    <div className="entry" data-on={c.on || undefined}>
      {c.on && <Room colors={colors} />}
      <OwnRow own={c.own} art={<Art art={c.art} parts={c.parts} />}>
        <Pick choice={c}>
          <span>{c.name}</span>
          <Art art={c.art} parts={c.parts} />
        </Pick>
      </OwnRow>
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
