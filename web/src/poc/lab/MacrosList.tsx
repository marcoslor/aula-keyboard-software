'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { parseMacroCode, type LayerId } from '@/lib/actions';
import { MACRO_MAX_SIZE, MACRO_NAME_CHARS, macrosSize, type Macro, type MacroEvent } from '@/lib/hid/protocol';
import { barsOf } from '@/lib/macro-bars';
import { typeText } from '@/lib/macro-text';
import type { Draft } from '@/state/draft';
import { useStore } from '@/state/store';
import { Button } from '@/ui/controls';
import { Icon } from '@/ui/Icon';
import { NEARLY_FULL, Trigger, Wait, nameOf, pair } from '@/ui/MacrosPanel';
import { MenuButton } from '@/ui/Owned';
import { useRecorder } from '@/ui/recorder';
import { OwnRow } from './Row';

const change = (i: number, patch: Partial<Macro>, stroke?: string) => useStore.getState().edit((d) => ({ ...d, macros: d.macros.map((m, j) => (j === i ? { ...m, ...patch } : m)) }), stroke);
function add(from?: Macro) {
  const { draft, edit, set } = useStore.getState();
  edit((d) => ({ ...d, macros: [...d.macros, from ?? { name: `Macro ${d.macros.length + 1}`, events: [] }] }));
  set({ macro: draft.macros.length });
}

/** The first key that plays it. */
function placeOf(draft: Draft, macro: number): string {
  const places = draft.layers.flatMap((l, layer) => [...l].filter(([, code]) => parseMacroCode(code)?.macro === macro).map(([key]) => nameOf(draft.model, layer as LayerId, key)));
  return places.length ? `On ${places[0]}${places.length > 1 ? ` and ${places.length - 1} more` : ''}` : 'Not on a key yet';
}

export function MacroNames() {
  const { draft, macro, set, deleteMacro } = useStore();
  return (
    <div className="lamps" role="group" aria-label="Macros">
      {draft.macros.map((m, i) => (
        <OwnRow
          key={i}
          own={{
            name: m.name || 'Unnamed',
            longest: MACRO_NAME_CHARS,
            items: [{ name: 'Duplicate', icon: 'plus', onClick: () => add({ ...m, name: `${m.name} copy`.slice(0, MACRO_NAME_CHARS) }) }],
            rename: (name) => change(i, { name }),
            remove: () => deleteMacro(i),
          }}
        >
          <button type="button" aria-pressed={i === macro} onClick={() => set({ macro: i })}>
            {m.name || 'Unnamed'}
            <small>{placeOf(draft, i)}</small>
          </button>
        </OwnRow>
      ))}
      <button type="button" className="add" onClick={() => add()}>
        <Icon name="plus" size={16} />
        New macro
      </button>
    </div>
  );
}

/** One macro from top to bottom: how to fill it, its steps, and the keys that play it. */
export function MacroList() {
  const { draft, macro: id } = useStore();
  const macro = draft.macros[id] as Macro | undefined;
  if (!macro) {
    return (
      <div className="list pane">
        <section className="now">
          <p>
            <strong>No macros yet</strong>
            <span>Keys, clicks and pauses, played back from a single press.</span>
          </p>
          <Button main onClick={() => add()}>
            Make one
          </Button>
        </section>
      </div>
    );
  }
  return <One key={id} id={id} macro={macro} full={macrosSize(draft.macros) / MACRO_MAX_SIZE} />;
}

function One({ id, macro, full }: { id: number; macro: Macro; full: number }) {
  const [recording, setRecording] = useState(false);
  const [timing, setTiming] = useState<'real' | 'even'>('real');
  const [text, setText] = useState('');
  useRecorder(recording, timing);
  const append = (events: MacroEvent[]) => change(id, { events: [...macro.events, ...events] });
  const long = macro.events.reduce((n, e) => n + e.delay, 0) / 1000;

  return (
    <div className="list pane">
      <section className="now">
        <p>
          <strong>{macro.name || 'Unnamed'}</strong>
          <span>{recording ? 'Type now' : macro.events.length ? `Takes ${long < 10 ? long.toFixed(1) : Math.round(long)} seconds` : 'Nothing in it yet'}</span>
        </p>
        <div className="buttons">
          <Button main on={recording} onClick={() => setRecording(!recording)}>
            <Icon name="record" size={16} />
            {recording ? 'Stop' : 'Record'}
          </Button>
          <Button on={timing === 'real'} title="Off, every step waits 20 ms" onClick={() => setTiming(timing === 'real' ? 'even' : 'real')}>
            Keep pauses
          </Button>
          <MenuButton
            items={[
              { name: 'Left click', onClick: () => append(pair('button', 1)) },
              { name: 'Right click', onClick: () => append(pair('button', 2)) },
              { name: 'Scroll up', onClick: () => append([{ type: 'wheel', code: 1, delay: 20 }]) },
              { name: 'Scroll down', onClick: () => append([{ type: 'wheel', code: -1, delay: 20 }]) },
            ]}
          >
            Mouse
          </MenuButton>
        </div>
        <form
          className="typed"
          onSubmit={(e) => {
            e.preventDefault();
            append(typeText(text));
            setText('');
          }}
        >
          <input className="field" placeholder="Text to type out" aria-label="Text to type out" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" disabled={!text}>
            Add
          </Button>
        </form>
        {full >= NEARLY_FULL && <p role="status">{full > 1 ? 'Too much for the keyboard’s memory' : `Macro memory ${Math.round(full * 100)}% full`}</p>}
      </section>
      <Trigger id={id} />
      {macro.events.length > 0 && <Presses events={macro.events} live={recording} onChange={(events, stroke) => change(id, { events }, stroke)} />}
    </div>
  );
}

/** Every press in turn. One that starts while another is held stands further in. */
function Presses({ events, live, onChange }: { events: readonly MacroEvent[]; live: boolean; onChange(e: MacroEvent[], stroke?: string): void }) {
  const [open, setOpen] = useState<number | null>(null);
  const { bars } = useMemo(() => barsOf(events, () => 1), [events]);
  const end = useRef<HTMLDivElement>(null);
  // Follows what is being typed.
  useEffect(() => {
    if (live) end.current!.scrollIntoView({ block: 'end' });
  }, [live, events]);
  const wait = (i: number, delay: number) => onChange(events.map((e, j) => (j === i ? { ...e, delay } : e)), `wait-${i}`);

  return (
    <section className="presses" aria-label="Steps">
      <h2>
        {bars.length} {bars.length === 1 ? 'step' : 'steps'}
        {!live && (
          <button type="button" className="plain" onClick={() => onChange([])}>
            Clear
          </button>
        )}
      </h2>
      {bars.map((b) => {
        const on = b.from === open;
        const straight = b.to === b.from + 1;
        return (
          <div key={b.from} className="entry" data-on={on || undefined} style={{ marginLeft: Math.min(b.lane, 5) * 20 }}>
            <button type="button" className="row" aria-expanded={on} onClick={() => setOpen(on ? null : b.from)}>
              {b.name}
              {!on && <small>{straight ? `held ${events[b.from].delay} ms` : b.to === null ? `then ${events[b.from].delay} ms` : 'held'}</small>}
            </button>
            {on && (
              <div className="press-body">
                <Wait label={b.to === null ? 'Then wait' : straight ? 'Held for' : 'Next step after'} value={events[b.from].delay} onChange={(ms) => wait(b.from, ms)} />
                {b.to !== null && <Wait label="Then wait" value={events[b.to].delay} onChange={(ms) => wait(b.to!, ms)} />}
                <Button onClick={() => (setOpen(null), onChange(events.filter((_, i) => i !== b.from && i !== b.to)))}>
                  <Icon name="bin" size={18} />
                  Remove
                </Button>
              </div>
            )}
          </div>
        );
      })}
      <div ref={end} />
    </section>
  );
}
