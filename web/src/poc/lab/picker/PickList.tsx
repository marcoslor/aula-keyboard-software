'use client';

import { COLORWAYS, colorwaysOf } from '@/lib/colorways';
import { useStore } from '@/state/store';
import { BoardShape } from '@/ui/BoardShape';
import { Ends } from './Picker';
import { choose, useThere, wornBy } from './state';

/** Keyboards like any other list here: the chosen one is larger, with its colours in it. */
export function PickList() {
  const store = useStore();
  const { model, colorway } = store;
  const { models } = useThere();
  return (
    <div className="column picking">
      <div className="list">
        <div className="entries">
          {models.map((m) => {
            const on = m.id === model;
            return (
              <div key={m.id} className="entry" data-on={on || undefined}>
                <button type="button" className="row" aria-pressed={on} onClick={() => choose(m.id)}>
                  <span>{m.name}</span>
                  <i className="mine" style={{ width: (m.width + 0.9) * (on ? 9 : 5.4) }}>
                    <BoardShape model={m} colorway={COLORWAYS[wornBy(m, store)]} />
                  </i>
                </button>
                {on && (
                  <div className="entry-body coats-body">
                    <p>{COLORWAYS[colorway].name}</p>
                    <div className="coat-grid" role="group" aria-label="Colour">
                      {colorwaysOf(m).map((c) => (
                        <button key={c.id} type="button" aria-label={c.name} title={c.name} aria-pressed={c.id === colorway} onClick={() => choose(m.id, c.id)}>
                          <BoardShape model={m} colorway={c} />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <Ends />
    </div>
  );
}
