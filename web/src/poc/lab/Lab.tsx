'use client';

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { COLORWAYS } from '@/lib/colorways';
import { useStore } from '@/state/store';
import { Board } from '@/ui/Board';
import { hexToRgb, mix, rgbToHex } from '@/ui/color';
import { HistoryMenu } from '@/ui/HistoryMenu';
import { KeyboardMenu } from '@/ui/KeyboardMenu';
import { SaveBar } from '@/ui/SaveBar';
import { useSession } from '@/ui/session';
import { Desk } from './Desk';
import { Dial } from './Dial';
import { Rail } from './Rail';
import { Sentence } from './Sentence';
import { MakeRoom, Surface, type Insets, type Made } from './Frame';
import { MATERIALS, Material, type MaterialName } from './Material';

const PROTOTYPES: { name: string; insets: Insets; body: () => ReactNode }[] = [
  { name: 'List', insets: { top: 70, right: 420, bottom: 60, left: 230 }, body: Rail },
  { name: 'Dial', insets: { top: 70, right: 330, bottom: 60, left: 470 }, body: Dial },
  { name: 'Desk', insets: { top: 70, right: 730, bottom: 60, left: 40 }, body: Desk },
  { name: 'Sentence', insets: { top: 70, right: 40, bottom: 60, left: 560 }, body: Sentence },
];

const blend = (a: string, b: string, t: number) => rgbToHex(mix(hexToRgb(a)!, hexToRgb(b)!, t));

export function Lab() {
  const [at, setAt] = useState(0);
  const { mode, colorway, room } = useStore();
  useSession();
  useEffect(() => {
    const read = () => setAt(Math.max(0, PROTOTYPES.findIndex((p) => p.name.toLowerCase() === location.hash.slice(1))));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  const dim = room === 'auto' ? mode === 'light' : room === 'dim';
  const look = COLORWAYS[colorway][dim ? 'dim' : 'lit'];
  useEffect(() => document.documentElement.style.setProperty('--page', look.field), [look]);
  const { name, insets: rest, body: Body } = PROTOTYPES[at];
  const [aside, setAside] = useState(0);
  const [material, setMaterial] = useState<MaterialName>('Dither');
  const [moving, setMoving] = useState(false);
  const { mod } = COLORWAYS[colorway].caps;
  const made: Made = useMemo(() => ({ name: material, colors: [look.field, look.well, look.ghost, blend(look.ghost, mod.cap, 0.4), mod.cap], moving }), [material, look, mod, moving]);
  const filled = name === 'List' && material !== 'Flat' ? material : null;
  const insets = useMemo(() => ({ ...rest, left: rest.left + aside }), [rest, aside]);
  return (
    <div className="app lab" data-lab={name} data-dim={dim} style={Object.fromEntries(Object.entries(look).map(([k, v]) => [`--${k}`, v])) as CSSProperties}>
      <main className="stage">
        {filled && <Material key={filled} name={filled} colors={made.colors} most={0.78} moving={moving} />}
        <Board dim={dim} insets={insets} />
        <MakeRoom value={setAside}>
          <Surface value={made}>
            <Body key={name} />
          </Surface>
        </MakeRoom>
        <div className="lab-top">
          <HistoryMenu />
          <KeyboardMenu dim={dim} />
        </div>
        <SaveBar />
        {name === 'List' && (
          <div className="lab-switch lab-materials" role="group" aria-label="Material">
            {MATERIALS.map((m) => (
              <button key={m} type="button" aria-pressed={m === material} onClick={() => setMaterial(m)}>
                {m}
              </button>
            ))}
            <button type="button" aria-pressed={moving} onClick={() => setMoving(!moving)}>
              Move
            </button>
          </div>
        )}
        <nav className="lab-switch" aria-label="Prototypes">
          {PROTOTYPES.map((p, i) => (
            <a key={p.name} href={`#${p.name.toLowerCase()}`} aria-current={i === at || undefined}>
              {i + 1} {p.name}
            </a>
          ))}
        </nav>
      </main>
    </div>
  );
}
