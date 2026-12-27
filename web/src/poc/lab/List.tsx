'use client';

import { Fragment, useEffect, useRef, type RefObject } from 'react';
import { useStore } from '@/state/store';
import { useLamps, type Choice, type Lamp, type LampId } from './lamps';
import { Dots, Pick, Ribbons, Sections, Steps, openLamp } from './parts';
import { Room } from './Room';

/** Where the eye rests, as a share of the list's height. The light that's there is the one in view. */
const EYE = 0.38;
/** A jump has surely landed by then. */
const LANDED = 900;

/**
 * Where you are, which light, and one list with all of them. Scrolling on from
 * one light gets to the next, and the keyboard turns to it. What's chosen opens
 * where it stands.
 */
export function List({ colors, stage }: { colors: readonly string[]; stage: RefObject<HTMLElement | null> }) {
  const lamps = useLamps();
  const { zone, mode } = useStore();
  const lamp = lamps.find((l) => l.id === zone) ?? lamps[0];
  const list = useRef<HTMLDivElement>(null);
  /** The light that scrolling got to. Any other was asked for elsewhere, so the list has to go there. */
  const reached = useRef<LampId>('keys');
  const jumping = useRef(0);

  useEffect(() => {
    const el = list.current;
    if (!el || reached.current === lamp.id) return;
    reached.current = lamp.id;
    clearTimeout(jumping.current);
    jumping.current = window.setTimeout(() => (jumping.current = 0), LANDED);
    const to = el.querySelector<HTMLElement>(`[data-lamp=${lamp.id}]`)!;
    el.scrollTo({ top: lamp.id === 'keys' ? 0 : to.offsetTop - 24, behavior: 'smooth' });
  }, [lamp.id, mode]);

  // Over the keyboard, the wheel moves the list as well.
  useEffect(() => {
    const el = stage.current!;
    const roll = (e: WheelEvent) => {
      if (e.ctrlKey || (e.target as Element).closest('.list, [popover]')) return;
      list.current?.scrollBy({ top: e.deltaY * (e.deltaMode ? 30 : 1) });
    };
    el.addEventListener('wheel', roll, { passive: true });
    return () => el.removeEventListener('wheel', roll);
  }, [stage]);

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
      <Sections />
      {mode === 'light' && (
        <>
          <div className="lamps" role="group" aria-label="Lights">
            {lamps.map((l) => (
              <button key={l.id} type="button" aria-pressed={l === lamp} onClick={() => openLamp(l.id)}>
                {l.name}
                <small>{l.now}</small>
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
      )}
    </>
  );
}

/** A scene is all of its lights: the keys, the sides next to them, and the badge strip below. */
function Art({ choice }: { choice: Choice }) {
  if (!choice.parts) return <Dots>{choice.art}</Dots>;
  const [edge, badge] = (['edge', 'badge'] as const).map((id) => choice.parts!.find((p) => p.id === id)?.art);
  return (
    <span className="scene-art">
      {edge && <span className="side">{edge}</span>}
      <Dots>{choice.art}</Dots>
      {edge && <span className="side">{edge}</span>}
      {badge && <span className="badge">{badge}</span>}
    </span>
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
      {lamp.groups.map((g, n) => (
        <Fragment key={g.name}>
          {n > 0 && <h2>{g.name}</h2>}
          {g.choices.map((c) => (
            <div key={c.id} className="entry" data-on={c.on || undefined}>
              {c.on && <Room colors={colors} />}
              <Pick choice={c}>
                {c.name}
                <Art choice={c} />
              </Pick>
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
              {c.on && (lamp.bright || lamp.ink) && (
                <div className="entry-body">
                  <div>
                    <div className="pair">
                      {lamp.bright && <Steps label="Brightness" dial={lamp.bright} done={lamp.done} />}
                      {lamp.speed && <Steps label="Speed" dial={lamp.speed} done={lamp.done} />}
                    </div>
                    {lamp.flip && (
                      <button type="button" className="plain" onClick={lamp.flip}>
                        Reverse direction
                      </button>
                    )}
                  </div>
                  {lamp.ink && <Ribbons ink={lamp.ink} done={lamp.done} />}
                </div>
              )}
            </div>
          ))}
        </Fragment>
      ))}
    </div>
  );
}
