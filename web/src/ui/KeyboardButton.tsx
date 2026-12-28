'use client';

import type { CSSProperties } from 'react';
import { COLORWAYS, type ColorwayId } from '@/lib/colorways';
import { MODELS } from '@/lib/models';
import { useStore } from '@/state/store';
import { Icon } from './Icon';
import { Links } from './Links';
import { Spinner } from './Spinner';

/** Three caps that tell the colour versions apart. */
function Caps({ id }: { id: ColorwayId }) {
  const c = COLORWAYS[id];
  const [a, b, d] = c.fade ? [c.fade[0], c.fade[2], c.fade[5]] : [c.caps.alpha.cap, c.caps.mod.cap, c.caps.accent.cap];
  return <i className="caps" style={{ '--a': a, '--b': b, '--c': d } as CSSProperties} aria-hidden />;
}

/** Which keyboard it is and how it is doing, and connecting it. */
export function KeyboardButton({ onOpen }: { onOpen: () => void }) {
  const { model, colorway, device, connect } = useStore();
  const linked = device.status === 'ready' || device.status === 'writing';
  const connecting = device.status === 'connecting';
  const link = { wired: 'USB cable', wireless: '2.4 GHz', bluetooth: 'Bluetooth' }[device.link ?? 'wireless'];
  const battery = linked && device.battery !== null && `${device.battery}%`;
  const state = linked ? ['Connected', link, battery && `battery ${battery}`].filter(Boolean).join(', ') : 'Not connected';

  return (
    <div className="keyboard">
      <Links />
      <button type="button" className="keyboard-button" aria-haspopup="dialog" title={`${COLORWAYS[colorway].name}. ${state}`} disabled={connecting} onClick={onOpen}>
        <Caps id={colorway} />
        <span>{[MODELS[model].name, battery].filter(Boolean).join(', ')}</span>
        <Icon name="open" size={16} />
      </button>
      {!linked && (
        <button
          type="button"
          className="connect"
          aria-label={connecting ? undefined : 'Connect keyboard'}
          disabled={connecting}
          data-busy={connecting || undefined}
          style={{ '--progress': device.progress } as CSSProperties}
          onClick={() => void connect()}
        >
          {connecting ? (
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
    </div>
  );
}
