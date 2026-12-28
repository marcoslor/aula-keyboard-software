'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CODE_BADGE_MODE, CODE_BATTERY, LAYERS } from '@/lib/actions';
import type { RGB } from '@/lib/hid/protocol';
import { useStore } from '@/state/store';
import { keyName } from './Board';
import { rgbToHex } from './color';
import { Button } from './controls';
import { canPopOut, popOut } from './Mini';
import { PaintTools } from './PaintTools';
import { toScreen, useTone } from './tone';
import { Ribbons } from './parts';

/** Which key does something, wherever it was put. */
function Shortcut({ code, does }: { code: number; does: string }) {
  const { draft } = useStore();
  for (const { id, name } of LAYERS) {
    const key = [...draft.layers[id]].find(([, c]) => c === code)?.[0];
    if (key !== undefined) {
      return (
        <>
          <strong>{id ? `${name} + ${keyName(draft.model, key)}` : keyName(draft.model, key)}</strong> {does}
        </>
      );
    }
  }
  return <>no key {does}: add one in Keys</>;
}

/** How many of the colours on the board are at hand. */
const AT_HAND = 6;

/** What's needed to paint: the tools, whole groups of keys, and the colour in hand. */
export function PaintBody() {
  const { tool, brush, brush2, draft, set, endStroke } = useStore();
  const [end, setEnd] = useState<0 | 1>(0);
  const tone = useTone();
  const blend = tool === 'gradient';
  const hands = blend ? [brush, brush2] : [brush];
  const used = useMemo(() => {
    const count = new Map<string, { color: RGB; n: number }>();
    for (const levels of draft.keyColors.values()) {
      const color = toScreen(tone, levels);
      const at = rgbToHex(color);
      count.set(at, { color, n: (count.get(at)?.n ?? 0) + 1 });
    }
    return [...count.values()].sort((a, b) => b.n - a.n).map((c) => c.color);
  }, [draft.keyColors, tone]);
  const held = hands.map(rgbToHex);
  const slots = [...hands, ...used.filter((c) => !held.includes(rgbToHex(c))).slice(0, AT_HAND)];
  const active = blend ? end : 0;
  // Choosing a colour means wanting to paint with it.
  const take = (c: RGB) => set({ [active ? 'brush2' : 'brush']: c, ...(tool === 'eraser' || tool === 'picker' ? { tool: 'brush' as const } : {}) });
  return (
    <div className="paint-body">
      <PaintTools />
      <Ribbons ink={{ slots, active, pick: (i) => (i < hands.length ? setEnd(i as 0 | 1) : take(slots[i])), mix: take }} done={endStroke} />
    </div>
  );
}

/** What a live animation needs besides brightness and speed. */
export function LiveBody() {
  const { live, mini, showSettings, device, stopShow, set } = useStore();
  if (!live) return null;
  const linked = device.status === 'ready' || device.status === 'writing';
  return (
    <div className="live-body">
      {live.id === 'message' && (
        <input className="field says" aria-label="Message" value={showSettings.text} maxLength={80} spellCheck={false} placeholder="Hello" onChange={(e) => set({ showSettings: { ...showSettings, text: e.target.value } })} />
      )}
      <p className="note">
        {!linked && 'Connect your keyboard to see it there.'}
        {linked && (
          <>
            {mini ? 'Keep this tab open too. ' : `Keep this tab open. Out of sight, browsers slow it down${canPopOut() ? ', unless you pop it out' : ''}. `}
            <Link href="/live" target="_blank">
              Why?
            </Link>
          </>
        )}
      </p>
      <div className="buttons">
        {linked && !mini && canPopOut() && <Button onClick={() => void popOut()}>Pop out</Button>}
        <Button onClick={stopShow}>Stop</Button>
      </div>
    </div>
  );
}

/** The badge strip as a battery gauge is the keyboard's own doing. */
export function GaugeBody() {
  const { gauge } = useStore();
  return (
    <p className="note">
      {gauge === 'on' ? (
        <>
          Only the keyboard itself can switch this on. <Shortcut code={CODE_BATTERY} does="shows the battery" />, and <Shortcut code={CODE_BADGE_MODE} does="goes back" />.
        </>
      ) : (
        <>
          Still showing the battery? <Shortcut code={CODE_BADGE_MODE} does="goes back" />.
        </>
      )}
    </p>
  );
}
