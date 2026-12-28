'use client';

import { useEffect, useRef, useState } from 'react';
import { loadDraft, saveDraft } from '@/state/draft';
import { useStore, type BoardView } from '@/state/store';
import { Button } from './controls';
import { OwnTabs } from './Owned';
import { readable } from './wire';

/** The OEM app's presets, in seconds. */
export const SLEEP = [30, 60, 120, 180, 300, 600, 900, 1200, 0];
export const sleepName = (s: number) => (s === 0 ? 'Never' : s < 60 ? `${s} s` : `${s / 60} min`);

export const VIEWS = [
  { id: 'settings', name: 'Settings' },
  { id: 'colours', name: 'Colour match' },
  { id: 'setups', name: 'Profiles' },
  { id: 'log', name: 'USB log' },
] as const satisfies readonly { id: BoardView; name: string }[];

export const DEBOUNCE = [1, 2, 3, 4, 5];

/** One match for each set of switches, because the housings and caps change the light. */
export function Colours() {
  const { calibrations, calibration, useCalibration: pick, renameCalibration, deleteCalibration, startMatching, connect, device } = useStore();
  const connected = device.status === 'ready' || device.status === 'writing';
  const busy = device.status === 'writing' || device.status === 'connecting';
  const now = calibrations.find((c) => c.id === calibration);
  return (
    <div className="colours">
      <section className="welcome">
        <h2>Make your keyboard match the screen.</h2>
        <div className="buttons">
          {connected ? (
            <Button main disabled={busy} onClick={() => void startMatching()}>
              {busy ? 'Lighting it up…' : now ? 'Match again' : 'Start matching'}
            </Button>
          ) : (
            <Button main disabled={busy} onClick={() => void connect()}>
              Connect keyboard
            </Button>
          )}
          {connected && now && (
            <Button disabled={busy} onClick={() => void startMatching(true)}>
              Match other switches
            </Button>
          )}
        </div>
      </section>
      <section>
        {calibrations.length > 0 ? (
          <>
            <h2>In use</h2>
            <OwnTabs label="Match in use" value={calibration} items={calibrations} onPick={pick} onName={renameCalibration} onDelete={deleteCalibration}>
              <button type="button" aria-pressed={!now} onClick={() => pick(null)}>
                No match
              </button>
            </OwnTabs>
          </>
        ) : (
          <p className="lead">Your keyboard lights up in test colours, and you point at the closest ones here. After that, a colour you choose is the colour you get.</p>
        )}
      </section>
    </div>
  );
}

export function download(label: string, data: unknown) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${label.replace(/[^\w-]+/g, '-').toLowerCase() || 'keyboard'}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function importProfile(file: File): Promise<void> {
  const { saveProfile, set } = useStore.getState();
  try {
    saveProfile(file.name.replace(/\.json$/i, ''), saveDraft(loadDraft(JSON.parse(await file.text()))));
  } catch (err) {
    const text = err instanceof SyntaxError ? 'That file isn’t valid JSON.' : (err as Error).message;
    set({ notice: { kind: 'error', text } });
  }
}

const ARROW = { tx: '→', rx: '←', note: '' };

export function CopyLog() {
  const log = useStore((s) => s.log);
  const [copied, setCopied] = useState(false);
  const text = () => log.map((l) => `${ARROW[l.dir] || '·'} ${l.text}`).join('\n');
  return (
    <Button
      disabled={!log.length}
      onClick={() => void navigator.clipboard.writeText(text()).then(() => setCopied(true))}
    >
      {copied ? 'Copied' : 'Copy all'}
    </Button>
  );
}

/** Every packet, with what it is in words. */
export function Log() {
  const log = useStore((s) => s.log);
  const list = useRef<HTMLOListElement>(null);

  // Follows new lines, unless someone has scrolled up to read.
  useEffect(() => {
    const el = list.current!;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 400) el.scrollTop = el.scrollHeight;
  }, [log]);

  return (
    <ol ref={list} className="log scroll" tabIndex={0} aria-label="USB log">
      {!log.length && <li className="log-note">Nothing sent yet</li>}
      {log.map((l, i) => (
        <li key={`${l.at}-${i}`} data-dir={l.dir} className={l.dir === 'note' ? 'log-note' : undefined}>
          {l.dir === 'note' ? (
            l.text
          ) : (
            <>
              <span>
                <b aria-label={l.dir === 'tx' ? 'Sent' : 'Received'}>{ARROW[l.dir]}</b> {readable(l.text)}
              </span>
              <code>{l.text}</code>
            </>
          )}
        </li>
      ))}
    </ol>
  );
}
