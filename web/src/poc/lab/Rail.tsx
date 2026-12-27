'use client';

import { Fragment, useContext } from 'react';
import { useStore } from '@/state/store';
import { Surface } from './Frame';
import { useLamps, type Lamp } from './lamps';
import { Material } from './Material';
import { Dots, Pick, Ribbons, Sections, Steps, openLamp } from './parts';

/** One: a column for where you are, and one long list. What's chosen opens where it stands. */
export function Rail() {
  const lamps = useLamps();
  const { zone, mode } = useStore();
  const lamp = lamps.find((l) => l.id === zone) ?? lamps[0];
  return (
    <>
      <div className="rail">
        <Sections />
        {mode === 'light' && (
          <div className="rail-lamps" role="group" aria-label="Lights">
            {lamps.map((l) => (
              <button key={l.id} type="button" aria-pressed={l === lamp} onClick={() => openLamp(l.id)}>
                {l.name}
                <small>{l.now}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      {mode === 'light' && <List key={lamp.id} lamp={lamp} />}
    </>
  );
}

function List({ lamp }: { lamp: Lamp }) {
  const { name, colors, moving } = useContext(Surface);
  return (
    <div className="list">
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
              {c.on && name !== 'Flat' && <Material key={name} row name={name} colors={[colors[1], ...colors.slice(1)]} most={0.72} moving={moving} />}
              <Pick choice={c} className="row">
                {c.name}
                <Dots>{c.art}</Dots>
              </Pick>
              {c.on && (lamp.bright || lamp.ink) && (
                <div className="entry-body">
                  <div className="pair">
                    {lamp.bright && <Steps label="Brightness" dial={lamp.bright} done={lamp.done} />}
                    {lamp.speed && <Steps label="Speed" dial={lamp.speed} done={lamp.done} />}
                  </div>
                  {lamp.ink && <Ribbons ink={lamp.ink} done={lamp.done} />}
                  {lamp.flip && (
                    <button type="button" className="plain" onClick={lamp.flip}>
                      Reverse direction
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </Fragment>
      ))}
    </div>
  );
}
