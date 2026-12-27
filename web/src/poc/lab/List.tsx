'use client';

import { Fragment } from 'react';
import { useStore } from '@/state/store';
import { useLamps, type Lamp } from './lamps';
import { Dots, Pick, Ribbons, Sections, Steps, openLamp } from './parts';
import { Room } from './Room';

/** Where you are, which light, and one list. What's chosen opens where it stands. */
export function List({ colors }: { colors: readonly string[] }) {
  const lamps = useLamps();
  const { zone, mode } = useStore();
  const lamp = lamps.find((l) => l.id === zone) ?? lamps[0];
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
          <div className="list" key={lamp.id}>
            <Entries lamp={lamp} colors={colors} />
          </div>
        </>
      )}
    </>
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
                <Dots>{c.art}</Dots>
              </Pick>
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
