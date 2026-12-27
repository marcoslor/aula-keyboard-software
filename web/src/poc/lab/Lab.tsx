'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { COLORWAYS } from '@/lib/colorways';
import { MODELS } from '@/lib/models';
import { runsOn } from '@/scene/board-scene';
import { isDim, useStore } from '@/state/store';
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
import { Sections } from './parts';
import { Picker, Trying } from './picker/Picker';
import { PickList } from './picker/PickList';
import { leaveFor, openPicker, usePicking } from './picker/state';
import { Room, type Box } from './Room';

const blend = (a: string, b: string, t: number) => rgbToHex(mix(hexToRgb(a)!, hexToRgb(b)!, t));
/** How bright a colour looks, 0–1, as the accessibility guidelines count it. */
const shine = (hex: string) => {
  const [r, g, b] = hexToRgb(hex)!.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [x, y] = [shine(a), shine(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
/** Ink that steps back, but only as far as it can still be read on every colour. */
function softer({ ink, field, well }: { ink: string; field: string; well: string }): string {
  for (let t = 0.6; t < 1; t += 0.04) {
    const soft = blend(field, ink, t);
    if (contrast(soft, field) >= 4.6 && contrast(soft, well) >= 4.6) return soft;
  }
  return ink;
}
/** The room's shades from dark to light, none so close to the ink that words on it are lost. */
function shades({ field, well, ghost, ink }: Record<'field' | 'well' | 'ghost' | 'ink', string>, cap: string): string[] {
  const lighter = shine(ink) < shine(field);
  // Some rooms have ghosts in ink. As light, that would be a hole.
  const glow = lighter === shine(ghost) >= shine(field) || !lighter ? ghost : blend(well, '#ffffff', 0.55);
  const readable = (color: string, least: number) => {
    for (let t = 1; t > 0; t -= 0.05) {
      const c = blend(well, color, t);
      if (contrast(c, ink) >= least) return c;
    }
    return well;
  };
  const last = lighter && shine(cap) < shine(glow) ? blend(glow, '#ffffff', 0.6) : cap;
  return [field, well, readable(glow, 3.6), readable(blend(glow, last, 0.4), 3.2), readable(last, 3)];
}
const MASKS = { '--fade-down': fadeDown, '--fade-up': fadeUp, '--fade-across': fadeAcross };

export function Lab() {
  const { mode, zone, model, colorway, saving } = useStore();
  // Zoomed in on a strip at the left, the rest of the board goes on behind the list.
  const over = mode === 'light' && (zone === 'badge' || zone === 'edge') && runsOn(MODELS[model]);
  const stage = useRef<HTMLElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const free = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<Box>({ left: 230, right: 420, bottom: 60, top: 70 });
  /** All there is between the names and the list, for when it's close. */
  const [close, setClose] = useState<Box>();
  const [tall, setTall] = useState(false);
  useSession();

  // The stylesheet says where the keyboard goes, and the board follows.
  useEffect(() => {
    const measure = () => {
      const s = stage.current!.getBoundingClientRect();
      const within = (e: HTMLElement): Box => {
        const b = e.getBoundingClientRect();
        return { left: b.left - s.left, right: s.right - b.right, bottom: s.bottom - b.bottom, top: b.top - s.top };
      };
      setBox(within(slot.current!));
      setClose(within(free.current!));
      setTall(getComputedStyle(slot.current!).getPropertyValue('--tall').trim() === '1');
    };
    const size = new ResizeObserver(measure);
    size.observe(stage.current!);
    size.observe(slot.current!);
    size.observe(free.current!);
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

  const dim = useStore(isDim);
  const { open, kind, peek } = usePicking();
  const whole = open && kind !== 'list';
  const seen = COLORWAYS[peek ?? colorway];
  const look = seen[dim ? 'dim' : 'lit'];
  useEffect(() => document.documentElement.style.setProperty('--page', look.field), [look]);
  const { mod } = seen.caps;
  const colors = useMemo(() => shades(look, mod.cap), [look, mod]);
  const raised = useMemo(() => [colors[1], ...colors.slice(1)], [colors]);

  return (
    <div className="app lab" data-picking={open ? kind : undefined} data-dim={dim} data-saving={saving || undefined} aria-busy={saving} style={{ ...Object.fromEntries(Object.entries(look).map(([k, v]) => [`--${k}`, v])), ...MASKS, '--soft': softer(look), '--night': seen.dim.field } as CSSProperties}>
      <main className="stage" ref={stage}>
        <Room colors={colors} board={box} tall={tall} />
        <Board dim={dim} insets={box} free={close} />
        <h1 className="sr-only">AULA keyboard software</h1>
        <div className="frame" inert={saving || whole}>
          <div className="veil" />
          <div className="veil veil-list" data-on={over || undefined} />
          <div className="slot" ref={slot} />
          <div className="free" ref={free} />
          {open && kind === 'list' ? (
            <>
              <div className="contents" onClick={() => leaveFor(useStore.getState().mode)}>
                <Sections />
              </div>
              <PickList />
            </>
          ) : (
            <List colors={raised} stage={stage} />
          )}
          <div className="top">
            <HistoryMenu />
            <ProfileMenu />
            <KeyboardMenu dim={dim} onOpen={openPicker} />
          </div>
        </div>
        <Picker />
        <div className="saves" style={{ left: box.left, right: box.right }}>
          <RemovedNote />
          <SaveBar />
        </div>
        <Coffee />
        <Trying />
        <Mini />
      </main>
    </div>
  );
}
