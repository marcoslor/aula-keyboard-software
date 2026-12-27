'use client';

import { useEffect, useRef, useState } from 'react';
import { COFFEE } from '@/lib/site';
import { thanked } from '@/state/fondness';
import { useStore } from '@/state/store';
import { Button } from './controls';

type Mood = 'calm' | 'glad' | 'sad' | 'full';

/** Long enough to read the thanks. */
const THANKS_MS = 3200;
const LEAVE_MS = 220;

/** Asks for a coffee, once someone has been around for a while. In a corner, and never in the way. */
export function Coffee() {
  const { asking, set } = useStore();
  return asking ? <Ask onGone={() => set({ asking: false })} /> : null;
}

function Ask({ onGone }: { onGone: () => void }) {
  const [mood, setMood] = useState<Mood>('calm');
  const [leaving, setLeaving] = useState(false);
  const full = mood === 'full';

  useEffect(() => {
    if (!full) return;
    const t = setTimeout(() => setLeaving(true), THANKS_MS);
    return () => clearTimeout(t);
  }, [full]);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(onGone, LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving, onGone]);

  const feel = (mood: Mood) => () => setMood((now) => (now === 'full' ? now : mood));
  const over = (mood: Mood) => ({ onPointerEnter: feel(mood), onPointerLeave: feel('calm'), onFocus: feel(mood), onBlur: feel('calm') });
  const thank = () => {
    setMood('full');
    const { fondness, cheers, set } = useStore.getState();
    set({ fondness: thanked(fondness), cheers: cheers + 1 });
  };

  return (
    <aside className="coffee" role="dialog" aria-labelledby="coffee-title" data-mood={mood} data-leaving={leaving || undefined} onKeyDown={(e) => e.key === 'Escape' && setLeaving(true)}>
      <Cup />
      <div role="status">
        <h2 id="coffee-title">{full ? 'Thank you!' : 'Liking it?'}</h2>
        <p>{full ? 'That makes my day.' : 'This is free and open source. If it’s been good to you, a coffee helps me add more keyboards.'}</p>
      </div>
      {!full && (
        <div className="coffee-ways">
          <a className="coffee-buy" href={COFFEE} target="_blank" rel="noreferrer" onClick={thank} {...over('glad')}>
            Buy me a coffee
          </a>
          <span {...over('sad')}>
            <Button onClick={() => setLeaving(true)}>Not now</Button>
          </span>
        </div>
      )}
    </aside>
  );
}

/** It looks where the pointer goes, and fills up with good news. */
function Cup() {
  const cup = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const look = (e: PointerEvent) => {
      const el = cup.current!;
      const { left, top, width, height } = el.getBoundingClientRect();
      const [x, y] = [e.clientX - left - width * 0.42, e.clientY - top - height * 0.6];
      const far = Math.max(40, Math.hypot(x, y));
      el.style.setProperty('--x', `${(x / far) * 3}px`);
      el.style.setProperty('--y', `${(y / far) * 3}px`);
    };
    window.addEventListener('pointermove', look);
    return () => window.removeEventListener('pointermove', look);
  }, []);
  return (
    <svg ref={cup} className="cup" viewBox="0 0 120 120" width="112" height="112" aria-hidden>
      <defs>
        <clipPath id="cup-inside">
          <path d="M18 46h70v30a28 28 0 0 1-28 28H46a28 28 0 0 1-28-28Z" />
        </clipPath>
      </defs>
      <g className="cup-steam">
        <path d="M38 38c-6-6 5-10 0-17" />
        <path d="M54 38c-6-6 5-12 0-21" />
        <path d="M70 38c-6-6 5-10 0-17" />
      </g>
      <g className="cup-hearts">
        {[34, 54, 74].map((x) => (
          <path key={x} d={`M${x} 34c-9-6-7-13-3-13 2 0 3 2 3 3 0-1 1-3 3-3 4 0 6 7-3 13Z`} />
        ))}
      </g>
      <path className="cup-handle" d="M86 56h7a11 11 0 0 1 0 25h-8" />
      <g clipPath="url(#cup-inside)">
        <path className="cup-body" d="M18 46h70v60H18Z" />
        <path className="cup-coffee" d="M-52 50q8.75-7 17.5 0t17.5 0 17.5 0 17.5 0 17.5 0 17.5 0 17.5 0 17.5 0 17.5 0V130H-52Z" />
      </g>
      {[42, 64].map((x) => (
        <g key={x} className="cup-eye">
          <circle cx={x} cy="71" r="7.5" />
          <circle className="cup-pupil" cx={x} cy="71" r="4" />
        </g>
      ))}
      <path className="cup-mouth" d="M47 85Q53 90 59 85" />
    </svg>
  );
}
