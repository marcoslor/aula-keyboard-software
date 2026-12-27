'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { COLORWAYS } from '@/lib/colorways';
import { MODELS } from '@/lib/models';
import { slotSide } from '@/scene/board-scene';
import { MODES, isPainting, useStore, type Mode } from '@/state/store';
import { Board } from './Board';
import { BoardPanel } from './BoardPanel';
import { Coffee } from './Coffee';
import { HistoryMenu } from './HistoryMenu';
import { useNarrow } from './hooks';
import { KeyboardMenu } from './KeyboardMenu';
import { KeysPanel } from './KeysPanel';
import { LightPanel } from './LightPanel';
import { MatchPanel } from './MatchPanel';
import { MacrosPanel } from './MacrosPanel';
import { Mini } from './Mini';
import { PaintTools } from './PaintTools';
import { SaveBar } from './SaveBar';
import { ProfileMenu } from './ProfileMenu';
import { Readout } from './Readout';
import { StripStage } from './StripStage';
import { useSession } from './session';

const PANELS: Record<Mode, () => React.ReactNode> = {
  light: LightPanel,
  keys: KeysPanel,
  macros: MacrosPanel,
  board: BoardPanel,
};

export function App() {
  const { mode, zone, colorway, room, matching, model, saving } = useStore();
  const painting = useStore(isPainting);
  const stage = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1280, h: 560 });
  const narrow = useNarrow();

  // Lighting reads best with the room lights off.
  const dim = room === 'auto' ? mode === 'light' || matching !== null : room === 'dim';
  const look = COLORWAYS[colorway][dim ? 'dim' : 'lit'];

  const strip = mode === 'light' && !matching && !narrow && (zone === 'badge' || zone === 'edge') ? zone : null;

  const side = slotSide(MODELS[model]);

  useSession();

  useEffect(() => {
    const el = stage.current!;
    const o = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    o.observe(el);
    return () => o.disconnect();
  }, []);

  // Nothing can be reached while it saves, and after that whatever was in use is again.
  useLayoutEffect(() => {
    if (!saving) return;
    const was = document.activeElement;
    return () => {
      if (was instanceof HTMLElement && document.activeElement === document.body) requestAnimationFrame(() => was.focus({ preventScroll: true }));
    };
  }, [saving]);

  const insets = useMemo(() => {
    if (narrow) return { top: 108, bottom: 10, left: 12, right: 12 };
    const rim = Math.max(40, size.w * 0.07);
    // Words stand beside a strip, so the board makes room.
    return { top: 64 + Math.max(8, size.h * 0.16 - 42), bottom: 38, left: rim, right: rim, ...(strip && { [side === 'left' ? 'right' : 'left']: 20, [side]: Math.min(460, size.w * 0.32) }) };
  }, [size, narrow, strip, side]);

  useEffect(() => {
    document.documentElement.style.setProperty('--page', look.field);
  }, [look]);

  const Panel = matching ? MatchPanel : PANELS[mode];
  const vars = Object.fromEntries(Object.entries(look).map(([k, v]) => [`--${k}`, v])) as CSSProperties;

  return (
    <div className="app" data-dim={dim} data-slim={strip !== null || undefined} data-colorway={colorway} data-saving={saving || undefined} aria-busy={saving} style={vars}>
      <main className="stage" ref={stage}>
        <Readout />
        <Board dim={dim} insets={insets} />
        <Header dim={dim} />
        <div className="lock" inert={saving}>
          {painting && !matching && !narrow && <PaintTools />}
          {strip && <StripStage id={strip} side={side} />}
        </div>
        <SaveBar />
        <Coffee />
        <Mini />
      </main>
      <div className="lock" inert={saving}>
        <Panel key={matching ? 'match' : mode} />
      </div>
    </div>
  );
}

function Header({ dim }: { dim: boolean }) {
  const { mode, setMode, saving } = useStore();
  return (
    <header className="header" inert={saving}>
      <h1 className="sr-only">AULA keyboard software</h1>
      <nav className="tabs" aria-label="Sections">
        {MODES.map((m) => (
          <button key={m.id} type="button" aria-pressed={m.id === mode} onClick={() => setMode(m.id)}>
            {m.name}
          </button>
        ))}
      </nav>
      <div className="header-start">
        <ProfileMenu />
        <HistoryMenu />
      </div>
      <KeyboardMenu dim={dim} />
    </header>
  );
}
