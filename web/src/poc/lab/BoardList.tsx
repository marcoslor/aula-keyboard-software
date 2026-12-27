'use client';

import { useMemo, useRef, useState } from 'react';
import { editConfig, loadDraft, saveDraft } from '@/state/draft';
import { factoryReset, useStore, type BoardView } from '@/state/store';
import { Colours, CopyLog, DEBOUNCE, Log, SLEEP, VIEWS, download, importProfile, sleepName } from '@/ui/BoardPanel';
import { Button } from '@/ui/controls';
import { Icon } from '@/ui/Icon';
import { EffectLight } from '@/ui/Preview';
import { lightingOf } from '@/ui/selectors';
import { usePartsOf } from './lamps';
import { Steps } from './parts';
import { Art, OwnRow } from './Row';

export function BoardViews() {
  const { boardView, set, draft, profiles, calibrations, calibration, log } = useStore();
  const now: Record<BoardView, string> = {
    settings: draft.config.sleep ? `Sleeps after ${sleepName(draft.config.sleep)}` : 'Never sleeps',
    colours: calibrations.find((c) => c.id === calibration)?.name ?? 'Not matched',
    setups: profiles.find((p) => p.id === draft.setup)?.name ?? (profiles.length ? 'None in use' : 'None yet'),
    log: log.length ? `${log.length} lines` : 'Nothing sent yet',
  };
  return (
    <div className="lamps" role="group" aria-label="Board">
      {VIEWS.map((v) => (
        <button key={v.id} type="button" aria-pressed={v.id === boardView} onClick={() => set({ boardView: v.id })}>
          {v.name}
          <small>{now[v.id]}</small>
        </button>
      ))}
    </div>
  );
}

export function BoardList() {
  const view = useStore((s) => s.boardView);
  return (
    <div className="list pane" key={view} data-view={view}>
      {view === 'settings' ? (
        <Settings />
      ) : view === 'colours' ? (
        <Colours />
      ) : view === 'setups' ? (
        <Profiles />
      ) : (
        <>
          <CopyLog />
          <Log />
        </>
      )}
    </div>
  );
}

function Settings() {
  const { draft, edit, endStroke, device } = useStore();
  const { sleep, debounce } = draft.config;
  const steps = SLEEP.includes(sleep) ? SLEEP : [...SLEEP.slice(0, -1), sleep, 0].sort((a, b) => (a || 1e9) - (b || 1e9));
  return (
    <div className="board-settings">
      <Steps label="Sleep after" dial={{ value: steps.indexOf(sleep), names: steps.map(sleepName), set: (i) => edit((d) => editConfig(d, (c) => (c.sleep = steps[i])), 'sleep') }} done={endStroke} />
      <div>
        <Steps label="Debounce" dial={{ value: DEBOUNCE.indexOf(debounce), names: DEBOUNCE.map((ms) => `${ms} ms`), set: (i) => edit((d) => editConfig(d, (c) => (c.debounce = DEBOUNCE[i])), 'debounce') }} done={endStroke} />
        <p className="note">Raise it if a key types twice.</p>
      </div>
      <div>
        <Button onClick={() => edit(factoryReset)}>Go back to factory settings</Button>
        <p className="note">Lighting, keys and settings. Your macros stay, and nothing reaches the keyboard until you save.</p>
        {device.unread.length > 0 && <p className="note">The keyboard didn’t report its {device.unread.join(', ')}. You’re seeing what this browser last wrote.</p>}
      </div>
    </div>
  );
}

function Profiles() {
  const { profiles, saveProfile, useProfile: take, renameProfile, deleteProfile, draft } = useStore();
  const file = useRef<HTMLInputElement>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const partsOf = usePartsOf();
  const all = useMemo(() => profiles.map((p) => ({ ...p, draft: loadDraft(p.data) })), [profiles]);
  const now = profiles.find((p) => p.id === draft.setup);
  return (
    <div className="entries">
      <button type="button" className="row add" onClick={() => setFresh(saveProfile())}>
        <Icon name="plus" />
        Save as a new profile
      </button>
      <p className="note">{now ? `Saving to the keyboard updates ${now.name || 'this one'}.` : 'Lighting, keys, macros and settings under one name, to switch between from any screen.'}</p>
      {all.map((p, i) => {
        const on = p.id === draft.setup;
        const art = <Art art={<EffectLight dots model={p.draft.model} lighting={lightingOf(p.draft)} seed={i + 80} />} parts={partsOf(p.draft)} />;
        return (
          <OwnRow
            key={p.id}
            art={art}
            own={{
              name: p.name || 'Unnamed',
              fresh: p.id === fresh,
              // The one in use is what's here, saved or not.
              items: [{ name: 'Export to a file', icon: 'export', onClick: () => download(p.name, on ? saveDraft(draft) : p.data) }],
              rename: (n) => renameProfile(p.id, n),
              remove: () => (setFresh(null), deleteProfile(p.id)),
            }}
          >
            <button type="button" className="row" aria-pressed={on} onClick={() => !on && take(p.id)}>
              <span>{p.name || 'Unnamed'}</span>
              {art}
            </button>
          </OwnRow>
        );
      })}
      <h2>Files</h2>
      <button type="button" className="row add" onClick={() => file.current?.click()}>
        <Icon name="import" />
        Import a profile
      </button>
      <button type="button" className="row add" onClick={() => download(now?.name ?? '', saveDraft(draft))}>
        <Icon name="export" />
        Export this keyboard
      </button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void importProfile(f);
        }}
      />
    </div>
  );
}
