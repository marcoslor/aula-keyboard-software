'use client';

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { COLORWAYS } from '@/lib/colorways';
import { useStore } from '@/state/store';
import { Board } from '@/ui/Board';
import { HistoryMenu } from '@/ui/HistoryMenu';
import { KeyboardMenu } from '@/ui/KeyboardMenu';
import { SaveBar } from '@/ui/SaveBar';
import { useSession } from '@/ui/session';
import { Desk } from './Desk';
import { Dial } from './Dial';
import { Rail } from './Rail';
import { Sentence } from './Sentence';
import { MakeRoom, type Insets } from './Frame';

const PROTOTYPES: { name: string; insets: Insets; body: () => ReactNode }[] = [
  { name: 'List', insets: { top: 70, right: 420, bottom: 60, left: 230 }, body: Rail },
  { name: 'Dial', insets: { top: 70, right: 330, bottom: 60, left: 470 }, body: Dial },
  { name: 'Desk', insets: { top: 70, right: 730, bottom: 60, left: 40 }, body: Desk },
  { name: 'Sentence', insets: { top: 70, right: 40, bottom: 60, left: 560 }, body: Sentence },
];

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
  const insets = useMemo(() => ({ ...rest, left: rest.left + aside }), [rest, aside]);
  return (
    <div className="app lab" data-lab={name} data-dim={dim} style={Object.fromEntries(Object.entries(look).map(([k, v]) => [`--${k}`, v])) as CSSProperties}>
      <main className="stage">
        <Board dim={dim} insets={insets} />
        <MakeRoom value={setAside}>
          <Body key={name} />
        </MakeRoom>
        <div className="lab-top">
          <HistoryMenu />
          <KeyboardMenu dim={dim} />
        </div>
        <SaveBar />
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
