'use client';

import { useEffect, useRef } from 'react';
import { useStore } from '@/state/store';
import { Icon } from '@/ui/Icon';
import { Bands } from './Bands';
import { Stage } from './Stage';
import { KINDS, closePicker, openPicker, usePicking } from './state';
import { Wall } from './Wall';

/** What else has to do with the keyboard, and the way out. */
export function Ends() {
  const { device, connect, room } = useStore();
  const linked = device.status === 'ready' || device.status === 'writing';
  return (
    <div className="ends">
      {linked && (
        <button type="button" disabled={device.status === 'writing'} onClick={() => void connect()}>
          Connect another way
        </button>
      )}
      <button type="button" className="icon" aria-label={room === 'dim' ? 'Turn the room lights on' : 'Turn the room lights off'} title={room === 'dim' ? 'Lights on' : 'Lights off'} onClick={() => useStore.setState({ room: room === 'dim' ? 'lit' : 'dim' })}>
        <Icon name={room === 'dim' ? 'sun' : 'moon'} />
      </button>
      <button type="button" onClick={() => closePicker(false)}>
        Cancel
      </button>
      <button type="button" className="done" onClick={() => closePicker(true)}>
        Done
      </button>
    </div>
  );
}

/** The ways that take the whole room. The list has its place in the page. */
export function Picker() {
  const { kind, open } = usePicking();
  const box = useRef<HTMLDivElement>(null);
  const whole = open && kind !== 'list';

  useEffect(() => {
    if (!open) return;
    const was = document.activeElement;
    const out = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      closePicker(false);
    };
    window.addEventListener('keydown', out);
    return () => {
      window.removeEventListener('keydown', out);
      if (was instanceof HTMLElement) requestAnimationFrame(() => was.focus({ preventScroll: true }));
    };
  }, [open]);
  useEffect(() => {
    if (whole) box.current?.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ preventScroll: true });
  }, [whole, kind]);

  if (!whole) return null;
  return (
    <div ref={box} className="picker" data-kind={kind} role="dialog" aria-label="Your keyboard">
      {kind === 'wall' ? <Wall /> : kind === 'stage' ? <Stage /> : <Bands />}
      <Ends />
    </div>
  );
}

/** Goes through the pickers being tried. Only here until one is chosen. */
export function Trying() {
  const { kind } = usePicking();
  useEffect(() => {
    const asked = KINDS.find((k) => k.id === new URLSearchParams(location.search).get('picker'));
    if (asked) usePicking.setState({ kind: asked.id });
  }, []);
  const at = KINDS.findIndex((k) => k.id === kind);
  const go = (by: number) => {
    const next = KINDS[(at + by + KINDS.length) % KINDS.length].id;
    usePicking.setState({ kind: next, peek: null });
    history.replaceState(null, '', `?picker=${next}`);
    openPicker();
  };
  return (
    <div className="trying" role="group" aria-label="Keyboard picker prototype">
      <button type="button" aria-label="Previous picker" onClick={() => go(-1)}>
        <Icon name="back" />
      </button>
      <span aria-live="polite">{`${at + 1}. ${KINDS[at].name}`}</span>
      <button type="button" aria-label="Next picker" onClick={() => go(1)}>
        <Icon name="back" />
      </button>
    </div>
  );
}
