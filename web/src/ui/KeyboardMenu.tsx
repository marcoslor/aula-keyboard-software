'use client';

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { COLORWAYS, colorwaysOf, type ColorwayId } from '@/lib/colorways';
import { MODELS, MODEL_LIST } from '@/lib/models';
import { useStore } from '@/state/store';
import { BoardShape } from './BoardShape';
import { Icon } from './Icon';
import { Links } from './Links';
import { Spinner } from './Spinner';

/** Three caps that tell the colour versions apart. */
function Caps({ id }: { id: ColorwayId }) {
  const c = COLORWAYS[id];
  const [a, b, d] = c.fade ? [c.fade[0], c.fade[2], c.fade[5]] : [c.caps.alpha.cap, c.caps.mod.cap, c.caps.accent.cap];
  return <i className="caps" style={{ '--a': a, '--b': b, '--c': d } as CSSProperties} aria-hidden />;
}

/** The keyboard itself: connecting it, how it is doing, and which one it is. */
export function KeyboardMenu({ dim, onOpen }: { dim: boolean; /** Opens something else in place of the menu. */ onOpen?: () => void }) {
  const { model, useModel: pickModel, shelves, colorway, setColorway, toggleRoom, device, connect } = useStore();
  const linked = device.status === 'ready' || device.status === 'writing';
  const link = { wired: 'USB cable', wireless: '2.4 GHz', bluetooth: 'Bluetooth' }[device.link ?? 'wireless'];
  const battery = device.battery !== null && `${device.battery}%`;
  // Hundreds of small keys, so they are only there while the menu is.
  const [open, setOpen] = useState(false);
  const [pointed, setPointed] = useState<ColorwayId | null>(null);
  // First which keyboard, then which colour. A connected keyboard says which one it is.
  const [step, setStep] = useState<'model' | 'colour'>('model');
  const inColours = linked || step === 'colour';
  const menu = useRef<HTMLDivElement>(null);
  const was = useRef(inColours);
  useEffect(() => {
    if (was.current === inColours) return;
    was.current = inColours;
    // What was pressed is gone, so whoever uses the keyboard carries on from what's chosen.
    if (open) menu.current!.querySelector<HTMLElement>('[role=group] [aria-pressed=true]')?.focus({ preventScroll: true });
  }, [inColours, open]);
  const linkedNow = [linked ? 'Connected' : 'Not connected', linked && link, linked && battery && `battery ${battery}`].filter(Boolean).join(', ');

  return (
    <div className="keyboard">
      <Links />
      <button type="button" className="keyboard-button" {...(onOpen ? { onClick: onOpen } : { popoverTarget: 'keyboard-menu' })}>
        <Caps id={colorway} />
        <span>{[MODELS[model].name, linked && battery].filter(Boolean).join(', ')}</span>
        <Icon name="open" size={16} />
      </button>
      {!linked && (
        <button
          type="button"
          className="connect"
          aria-label={device.status === 'connecting' ? undefined : 'Connect keyboard'}
          disabled={device.status === 'connecting'}
          data-busy={device.status === 'connecting' || undefined}
          style={{ '--progress': device.progress } as CSSProperties}
          onClick={() => void connect()}
        >
          {device.status === 'connecting' ? (
            <>
              <Spinner />
              Reading
            </>
          ) : (
            <span>
              Connect<span> keyboard</span>
            </span>
          )}
        </button>
      )}
      {!onOpen && <div ref={menu} id="keyboard-menu" className="keyboard-menu board-menu" popover="auto" onBeforeToggle={(e) => (setOpen(e.newState === 'open'), setPointed(null), setStep('model'))}>
        <p role="status">{linkedNow}</p>
        {open && !inColours && (
          <div className="models" role="group" aria-label="Which keyboard">
            {MODEL_LIST.map((m) => (
              <button key={m.id} type="button" aria-pressed={m.id === model} disabled={device.status === 'connecting'} onClick={() => (pickModel(m.id), setStep('colour'))}>
                <BoardShape toScale model={m} colorway={m.id === model ? COLORWAYS[colorway] : shelves[m.id] ? COLORWAYS[shelves[m.id]!.colorway] : colorwaysOf(m)[0]} />
                {m.name}
              </button>
            ))}
          </div>
        )}
        {open && inColours && (
          <>
            <div className="step-head">
              {!linked && (
                <button type="button" aria-label="Back to all keyboards" title="All keyboards" onClick={() => setStep('model')}>
                  <Icon name="back" />
                </button>
              )}
              <h2>{MODELS[model].name}</h2>
              <span aria-hidden>{COLORWAYS[pointed ?? colorway].name}</span>
            </div>
            <div className="colorways" role="group" aria-label="Keyboard colour" onPointerLeave={() => setPointed(null)}>
              {colorwaysOf(MODELS[model]).map((c) => (
                <button key={c.id} type="button" aria-label={c.name} aria-pressed={c.id === colorway} onClick={() => setColorway(c.id)} onPointerEnter={() => setPointed(c.id)}>
                  <BoardShape model={MODELS[model]} colorway={c} />
                </button>
              ))}
            </div>
          </>
        )}
        {linked && (
          <button type="button" disabled={device.status === 'writing'} onClick={() => void connect()}>
            <Icon name="plus" />
            Connect another way
          </button>
        )}
        <button type="button" onClick={() => toggleRoom(dim)}>
          <Icon name={dim ? 'sun' : 'moon'} />
          {dim ? 'Turn the room lights on' : 'Turn the room lights off'}
        </button>
        <Links named />
      </div>}
    </div>
  );
}
