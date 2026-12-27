'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { LAYERS, describe } from '@/lib/actions';
import { COLORWAYS } from '@/lib/colorways';
import { effectInfo } from '@/lib/effects';
import { MODELS, type Model } from '@/lib/models';
import { slotSide } from '@/scene/board-scene';
import { EFFECT_PER_KEY, type Macro, type RGB } from '@/lib/hid/protocol';
import { showName } from '@/lib/shows';
import { lookOf, type Draft } from '@/state/draft';
import { MODES, isPainting, lookName, useStore, type Mode } from '@/state/store';
import { Board, keyName } from './Board';
import { BoardPanel } from './BoardPanel';
import { rgbToHex } from './color';
import { Coffee } from './Coffee';
import { HistoryMenu } from './HistoryMenu';
import { useNarrow } from './hooks';
import { KeyboardMenu } from './KeyboardMenu';
import { KeysPanel } from './KeysPanel';
import { LightPanel } from './LightPanel';
import { MATCH_STEPS, MatchPanel } from './MatchPanel';
import { MacrosPanel } from './MacrosPanel';
import { Mini } from './Mini';
import { PaintTools } from './PaintTools';
import { SaveBar } from './SaveBar';
import { ProfileMenu } from './ProfileMenu';
import { StripStage } from './StripStage';
import { useScenes } from './scenes';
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

/** Small print doesn't work at this size, so long names fall back to the keycap label. */
function shortest(code: number, macros: readonly Macro[], strips: Model['strips']): string {
  if (!code) return '';
  const { name, cap } = describe(code, macros, strips);
  return name.length <= 16 ? name : cap;
}

/** What the lights add up to, while that's what is being chosen. */
function useSceneName(draft: Draft): string | null {
  const { mode, zone, scene } = useStore();
  const { own, made } = useScenes();
  if (mode !== 'light' || zone !== 'looks') return null;
  const here = lookOf(draft);
  const same = [...own, ...made].filter((s) => s.look === here);
  return (same.find((s) => s.id === scene) ?? same[0])?.name ?? null;
}

/** The giant word behind the keyboard: whatever is being edited right now. */
function Readout() {
  const { mode, zone, draft: own, trying, tool, brush, brush2, selection, layer, macro, device, notice, matching, paints, calibrations, calibration, live, tryingLive, saving } = useStore();
  const painting = useStore(isPainting);
  const draft = trying ?? own;
  const scene = useSceneName(draft);
  const showing = trying ? null : (tryingLive ?? live);
  const keys = [...selection];
  let word = '';
  let ink: RGB[] | null = null;
  // Up close to a strip there's no room behind the board.
  if (mode === 'light' && (zone === 'keys' || zone === 'paint' || zone === 'live' || zone === 'looks')) word = showing ? showName(showing.id) : scene ?? (draft.config.effect === EFFECT_PER_KEY ? 'Painted' : effectInfo(draft.config.effect).name);
  if (painting) {
    word = tool === 'eraser' ? 'Eraser' : rgbToHex(brush);
    if (tool !== 'eraser') ink = [brush, tool === 'gradient' ? brush2 : brush];
    if (tool === 'gradient') word = 'Gradient';
  }
  // Pictures of paint carry no name, so the one pointed at has it here.
  if (mode === 'light' && zone === 'paint' && trying) {
    word = lookName({ draft: trying, paints, calibrations, calibration });
    ink = null;
  }
  if (mode === 'keys') {
    word =
      keys.length === 0
        ? `${LAYERS[layer].name} layer`
        : keys.length > 1
          ? `${keys.length} keys`
          : shortest(draft.layers[layer].get(keys[0]) ?? 0, draft.macros, MODELS[draft.model].strips) || keyName(draft.model, keys[0]);
  }
  if (mode === 'macros') word = draft.macros[macro]?.name || 'Macros';
  if (mode === 'board') word = device.battery !== null ? `${device.battery}%` : MODELS[draft.model].name;

  if (matching) {
    word = MATCH_STEPS[matching.step].name;
    ink = null;
  }

  if (notice?.kind === 'asleep') {
    word = 'Asleep';
    ink = null;
  }

  if (saving || notice?.kind === 'done') {
    word = saving ? 'Saving' : 'Saved';
    ink = null;
  }

  return (
    <p className="readout" aria-hidden data-saving={saving || undefined} style={{ '--n': Math.max(5, word.length), '--progress': device.progress } as CSSProperties}>
      <span
        key={ink ? tool : word}
        className={ink ? 'inked' : undefined}
        style={ink ? { backgroundImage: `linear-gradient(90deg, ${ink.map(rgbToHex).join(', ')})` } : undefined}
      >
        {word}
      </span>
    </p>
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
