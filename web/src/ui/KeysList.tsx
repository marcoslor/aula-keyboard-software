'use client';

import { useMemo, useState } from 'react';
import { FN, LAYERS, actionGroups, describe, macroCode, type Action, type LayerId } from '@/lib/actions';
import type { KeyCode } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { assign, editConfig, type Draft } from '@/state/draft';
import { useStore } from '@/state/store';
import { keyName } from './Board';
import { useKeyCapture } from './capture';
import { Button } from './controls';
import { Icon } from './Icon';
import { Steps } from './parts';
import { Room } from './Room';
import { useTry } from './trying';

const TAP = 3;
const TAP_DEFAULT = 200;
const TAP_TIMES = [0, 100, 140, 200, 260, 300];

/** Pointed at, it shows on the keys that are picked. */
function ActionButton({ name, disabled, on, onClick, onTry }: { name: string; disabled: boolean; on: boolean; onClick: () => void; onTry: () => Draft }) {
  const { stop, ...hover } = useTry(disabled ? undefined : onTry);
  return (
    <button type="button" disabled={disabled} aria-pressed={on} onClick={() => (stop(), onClick())} {...hover}>
      {name}
    </button>
  );
}

/** Keys that don't do what they did out of the box. */
function changedKeys(draft: Draft, layer: LayerId): number[] {
  const [now, factory] = [draft.layers[layer], MODELS[draft.model].factory[layer]];
  return [...new Set([...now.keys(), ...factory.keys()])].filter((k) => (now.get(k) ?? 0) !== (factory.get(k) ?? 0));
}

export function Layers() {
  const { draft, layer, set } = useStore();
  return (
    <div className="lamps" role="group" aria-label="Layer">
      {LAYERS.map((l) => {
        const n = changedKeys(draft, l.id).length;
        return (
          <button key={l.id} type="button" title={l.hint} aria-pressed={l.id === layer} onClick={() => set({ layer: l.id })}>
            {l.name}
            <small>{n ? `${n} changed` : 'Not changed'}</small>
          </button>
        );
      })}
    </div>
  );
}

/** The key in hand, what it does, and everything it could do. */
export function KeysList({ colors }: { colors: readonly string[] }) {
  const { draft, layer, selection, edit, endStroke, device } = useStore();
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  /** The group opened by hand. The next key opens the group that its own action is in. */
  const [opened, setOpened] = useState<{ id: string | null; at: string } | null>(null);
  const model = MODELS[draft.model];
  const groups = useMemo(() => actionGroups(model), [model]);
  const all = [
    ...groups,
    ...(draft.macros.length ? [{ id: 'macros', name: 'Macros', actions: draft.macros.map((m, i): Action => ({ code: macroCode({ macro: i, mode: 'count', count: 1 }), name: m.name, cap: m.name })) }] : []),
  ];

  const keys = [...selection];
  const codes = new Set(keys.map((k) => draft.layers[layer].get(k) ?? 0));
  const code = codes.size === 1 ? [...codes][0] : null;
  const current = code === null ? null : describe(code, draft.macros, model.strips);
  const changed = changedKeys(draft, layer);
  const factory = keys.every((k) => !changed.includes(k));
  const at = `${layer} ${keys} ${code}`;
  const home = code ? all.find((g) => g.actions.some((a) => a.code === code))?.id : undefined;
  const open = opened?.at === at ? opened.id : (home ?? null);

  const does = !current ? 'Different actions' : !code ? (layer ? `Nothing on ${LAYERS[layer].name}` : 'Turned off') : layer === 0 ? (factory ? 'Not changed' : `Now ${current.name}`) : current.name;
  const put = (code: KeyCode | 'factory') =>
    keys.length &&
    edit((d) => {
      const next = assign(d, layer, keys, code);
      // The keyboard ignores the tap layer until it has a time to tell taps from holds.
      return layer === TAP && code && !d.config.tapTime ? editConfig(next, (c) => (c.tapTime = TAP_DEFAULT)) : next;
    });
  const capturing = listening && keys.length > 0;
  useKeyCapture(capturing, (code) => {
    put(code);
    setListening(false);
  });

  const words = query.trim().toLowerCase();
  const shown = words ? all.map((g) => ({ ...g, actions: g.actions.filter((a) => a.name.toLowerCase().includes(words) || g.name.toLowerCase().includes(words)) })).filter((g) => g.actions.length) : all;
  const { tapTime } = draft.config;
  const times = TAP_TIMES.includes(tapTime) ? TAP_TIMES : [...TAP_TIMES, tapTime].sort((a, b) => a - b);

  return (
    <div className="list pane">
      <section className="now" aria-label="Selected key">
        <p aria-live="polite">
          <strong>{!keys.length ? 'Pick a key' : keys.length === 1 ? keyName(draft.model, keys[0]) : `${keys.length} keys`}</strong>
          <span>{keys.length ? does : layer ? LAYERS[layer].hint : 'Drag across keys for several'}</span>
        </p>
        {keys.length > 0 ? (
          <div className="buttons">
            <Button main on={capturing} onClick={() => setListening(!listening)}>
              {capturing ? 'Press it now' : 'Press a key to assign'}
            </Button>
            <Button disabled={code === 0} onClick={() => put(0)}>
              Turn off
            </Button>
            <Button disabled={factory} onClick={() => put('factory')}>
              Reset
            </Button>
          </div>
        ) : (
          changed.length > 0 && <Button onClick={() => edit((d) => ({ ...d, layers: d.layers.map((l, i) => (i === layer ? model.factory[i] : l)) }))}>Reset every {LAYERS[layer].name} key</Button>
        )}
        {device.unread.includes('key assignments') && <p className="note">The keyboard didn’t report its keys, so this shows what the browser last wrote.</p>}
        {![...draft.layers[0].values()].includes(FN) && <p className="note">No key is set to Fn, so none of the Fn shortcuts will work.</p>}
        {layer === TAP && (
          <Steps
            label="A tap is shorter than"
            dial={{ value: times.indexOf(tapTime), names: times.map((t) => (t ? `${t} ms` : 'No taps')), set: (i) => edit((d) => editConfig(d, (c) => (c.tapTime = times[i])), 'tap-time') }}
            done={endStroke}
          />
        )}
      </section>
      <label className="search">
        <Icon name="search" size={18} />
        <input type="search" placeholder="Search actions" aria-label="Search actions" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="entries">
        {shown.map((g) => {
          const on = words !== '' || g.id === open;
          return (
            <div key={g.id} className="entry" data-on={on || undefined}>
              {on && !words && <Room colors={colors} />}
              <button type="button" className="row" aria-expanded={on} onClick={() => setOpened({ id: on ? null : g.id, at })}>
                {g.name}
                {!on && g.id === home && <small>{current?.name}</small>}
              </button>
              {on && (
                <div className="actions">
                  {g.actions.map((a) => (
                    <ActionButton key={`${a.code}-${a.name}`} name={a.name} disabled={!keys.length} on={keys.length > 0 && code === a.code} onClick={() => put(a.code)} onTry={() => assign(draft, layer, keys, a.code)} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {!shown.length && <p className="note">Nothing matches “{query}”. For a plain key or combination, use “Press a key to assign”.</p>}
      </div>
    </div>
  );
}
