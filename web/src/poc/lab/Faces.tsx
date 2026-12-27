'use client';

import { useEffect, useState } from 'react';
import { Icon } from '@/ui/Icon';
import { FACES } from './typefaces';

/** Goes through the typefaces being tried. Only here until one is chosen. */
export function Faces() {
  const [at, setAt] = useState(0);
  useEffect(() => {
    const asked = FACES.findIndex((f) => f.id === new URLSearchParams(location.search).get('type'));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    if (asked > 0) setAt(asked);
  }, []);
  const { text, names, settings, adjust, narrow } = FACES[at];
  useEffect(() => {
    const { style, dataset } = document.body;
    style.setProperty('font-family', text ?? '');
    style.setProperty('--names', names ?? '');
    style.setProperty('--names-adjust', names && adjust ? `${adjust}` : '');
    style.setProperty('font-variation-settings', settings ?? '');
    style.setProperty('font-size-adjust', !names && adjust ? `${adjust}` : '');
    dataset.names = names ? 'own' : '';
    dataset.narrow = narrow ? 'yes' : '';
  }, [text, names, settings, adjust, narrow]);
  const go = (by: number) => {
    const next = (at + by + FACES.length) % FACES.length;
    setAt(next);
    history.replaceState(null, '', `?type=${FACES[next].id}`);
  };
  return (
    <div className="faces" role="group" aria-label="Typeface">
      <button aria-label="Previous typeface" onClick={() => go(-1)}>
        <Icon name="back" />
      </button>
      <span aria-live="polite">{FACES[at].name}</span>
      <button aria-label="Next typeface" onClick={() => go(1)}>
        <Icon name="back" />
      </button>
    </div>
  );
}
