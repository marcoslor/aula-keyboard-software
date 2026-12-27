'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { COLORWAYS } from '@/lib/colorways';
import { useStore } from '@/state/store';
import { Board } from '@/ui/Board';
import { hexToRgb, mix, rgbToHex } from '@/ui/color';
import { Coffee } from '@/ui/Coffee';
import { HistoryMenu } from '@/ui/HistoryMenu';
import { KeyboardMenu } from '@/ui/KeyboardMenu';
import { Mini } from '@/ui/Mini';
import { RemovedNote } from '@/ui/Owned';
import { ProfileMenu } from '@/ui/ProfileMenu';
import { SaveBar } from '@/ui/SaveBar';
import { useSession } from '@/ui/session';
import { fadeAcross, fadeDown, fadeUp } from './dither';
import { List } from './List';
import { Room, type Box } from './Room';

const blend = (a: string, b: string, t: number) => rgbToHex(mix(hexToRgb(a)!, hexToRgb(b)!, t));
const MASKS = { '--fade-down': fadeDown, '--fade-up': fadeUp, '--fade-across': fadeAcross };

const VEILS = [
  { id: 'solid', name: 'Before' },
  { id: 'clear', name: 'Alpha' },
  { id: 'blur', name: 'Alpha + blur' },
  { id: 'glass', name: 'Mostly blur' },
] as const;

export function Lab() {
  const { mode, colorway, room, matching, saving } = useStore();
  const stage = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ left: 230, right: 420, bottom: 60, top: 70 });
  const [tall, setTall] = useState(false);
  const [veil, setVeil] = useState<(typeof VEILS)[number]['id']>('blur');
  useSession();

  // The stylesheet says where the keyboard goes, and the board follows.
  useEffect(() => {
    const measure = () => {
      const [s, b] = [stage.current!, slot.current!].map((e) => e.getBoundingClientRect());
      setBox({ left: b.left - s.left, right: s.right - b.right, bottom: s.bottom - b.bottom, top: b.top - s.top });
      setTall(getComputedStyle(slot.current!).getPropertyValue('--tall').trim() === '1');
    };
    const size = new ResizeObserver(measure);
    size.observe(stage.current!);
    size.observe(slot.current!);
    return () => size.disconnect();
  }, []);

  // Nothing can be reached while it saves, and after that whatever was in use is again.
  useLayoutEffect(() => {
    if (!saving) return;
    const was = document.activeElement;
    return () => {
      if (was instanceof HTMLElement && document.activeElement === document.body) requestAnimationFrame(() => was.focus({ preventScroll: true }));
    };
  }, [saving]);

  const dim = room === 'auto' ? mode === 'light' || matching !== null : room === 'dim';
  const look = COLORWAYS[colorway][dim ? 'dim' : 'lit'];
  useEffect(() => document.documentElement.style.setProperty('--page', look.field), [look]);
  const { mod } = COLORWAYS[colorway].caps;
  const colors = useMemo(() => [look.field, look.well, look.ghost, blend(look.ghost, mod.cap, 0.4), mod.cap], [look, mod]);
  const raised = useMemo(() => [colors[1], ...colors.slice(1)], [colors]);

  return (
    <div className="app lab" data-dim={dim} data-saving={saving || undefined} aria-busy={saving} style={{ ...Object.fromEntries(Object.entries(look).map(([k, v]) => [`--${k}`, v])), ...MASKS } as CSSProperties}>
      <main className="stage" ref={stage}>
        <Room colors={colors} board={box} tall={tall} />
        <Board dim={dim} insets={box} />
        <div className="veil" data-look={veil} />
        <h1 className="sr-only">AULA keyboard software</h1>
        <div className="frame" inert={saving}>
          <div className="slot" ref={slot} />
          <List colors={raised} stage={stage} />
          <div className="top">
            <HistoryMenu />
            <ProfileMenu />
            <KeyboardMenu dim={dim} />
          </div>
        </div>
        <div className="saves" style={{ left: box.left, right: box.right }}>
          <RemovedNote />
          <SaveBar />
        </div>
        {/* Only to compare them. */}
        <div className="veils" role="group" aria-label="Behind the names">
          {VEILS.map((v) => (
            <button key={v.id} type="button" aria-pressed={v.id === veil} onClick={() => setVeil(v.id)}>
              {v.name}
            </button>
          ))}
        </div>
        <Coffee />
        <Mini />
      </main>
    </div>
  );
}
