'use client';

import { Fragment } from 'react';
import { useStore } from '@/state/store';
import { useLamps } from './lamps';
import { Chart, Fader, Pick, Sections } from './parts';

/** Three: a mixing desk. Every light has its own channel, all of them in view, so there's nothing to open. */
export function Desk() {
  const lamps = useLamps();
  const { mode } = useStore();
  return (
    <>
      <div className="desk-nav">
        <Sections />
      </div>
      {mode === 'light' && (
        <div className="desk">
          {[lamps.at(-1)!, ...lamps.slice(0, -1)].map((l) => (
            <section key={l.id} className="channel" aria-label={l.name}>
              <h2>{l.name}</h2>
              <div className="channel-list">
                {l.off && (
                  <button type="button" aria-pressed={!l.lit} onClick={l.off}>
                    Off
                  </button>
                )}
                {l.groups.map((g, n) => (
                  <Fragment key={g.name}>
                    {n > 0 && <h3>{g.name}</h3>}
                    {g.choices.map((c) => (
                      <Pick key={c.id} choice={c}>
                        {c.name}
                      </Pick>
                    ))}
                  </Fragment>
                ))}
              </div>
              {l.bright && (
                <div className="channel-foot">
                  <div className="channel-ink">{l.ink && <Chart ink={l.ink} />}</div>
                  <div className="channel-faders">
                    <Fader label="Light" dial={l.bright} done={l.done} art={l.art} />
                    {l.speed && <Fader label="Speed" dial={l.speed} done={l.done} />}
                  </div>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </>
  );
}
