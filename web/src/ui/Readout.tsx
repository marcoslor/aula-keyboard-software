'use client';

import type { CSSProperties } from 'react';
import { LAYERS, describe } from '@/lib/actions';
import { effectInfo } from '@/lib/effects';
import { EFFECT_PER_KEY, type Macro, type RGB } from '@/lib/hid/protocol';
import { MODELS, type Model } from '@/lib/models';
import { showName } from '@/lib/shows';
import { lookOf, type Draft } from '@/state/draft';
import { isPainting, lookName, useStore } from '@/state/store';
import { keyName } from './Board';
import { rgbToHex } from './color';
import { MATCH_STEPS } from './MatchPanel';
import { useScenes } from './scenes';

/** Small print doesn't work at this size, so long names fall back to the keycap label. */
function shortest(code: number, macros: readonly Macro[], strips: Model['strips']): string {
  if (!code) return '';
  const { name, cap } = describe(code, macros, strips);
  return name.length <= 16 ? name : cap;
}

/** What the lights add up to, while that's what is being chosen. */
function useSceneName(draft: Draft): string | null {
  const { mode, zone, scene } = useStore();
  const { own, made } = useScenes();
  if (mode !== 'light' || zone !== 'looks') return null;
  const here = lookOf(draft);
  const same = [...own, ...made].filter((s) => s.look === here);
  return (same.find((s) => s.id === scene) ?? same[0])?.name ?? null;
}

/** The giant word behind the keyboard: whatever is being edited right now. */
export function Readout({ always }: { /** Up close to a strip too, where it's left to whoever shows it to hide it. */ always?: boolean }) {
  const { mode, zone, draft: own, trying, tool, brush, brush2, selection, layer, macro, device, notice, matching, paints, calibrations, calibration, live, tryingLive, saving } = useStore();
  const painting = useStore(isPainting);
  const draft = trying ?? own;
  const scene = useSceneName(draft);
  const showing = trying ? null : (tryingLive ?? live);
  const keys = [...selection];
  let word = '';
  let ink: RGB[] | null = null;
  // Up close to a strip there's no room behind the board.
  if (mode === 'light' && (always || zone === 'keys' || zone === 'paint' || zone === 'live' || zone === 'looks')) word = showing ? showName(showing.id) : scene ?? (draft.config.effect === EFFECT_PER_KEY ? 'Painted' : effectInfo(draft.config.effect).name);
  if (painting) {
    word = tool === 'eraser' ? 'Eraser' : rgbToHex(brush);
    if (tool !== 'eraser') ink = [brush, tool === 'gradient' ? brush2 : brush];
    if (tool === 'gradient') word = 'Gradient';
  }
  // Pictures of paint carry no name, so the one pointed at has it here.
  if (mode === 'light' && zone === 'paint' && trying) {
    word = lookName({ draft: trying, paints, calibrations, calibration });
    ink = null;
  }
  if (mode === 'keys') {
    word =
      keys.length === 0
        ? `${LAYERS[layer].name} layer`
        : keys.length > 1
          ? `${keys.length} keys`
          : shortest(draft.layers[layer].get(keys[0]) ?? 0, draft.macros, MODELS[draft.model].strips) || keyName(draft.model, keys[0]);
  }
  if (mode === 'macros') word = draft.macros[macro]?.name || 'Macros';
  if (mode === 'board') word = device.battery !== null ? `${device.battery}%` : MODELS[draft.model].name;

  if (matching) {
    word = MATCH_STEPS[matching.step].name;
    ink = null;
  }

  if (notice?.kind === 'asleep') {
    word = 'Asleep';
    ink = null;
  }

  if (saving || notice?.kind === 'done') {
    word = saving ? 'Saving' : 'Saved';
    ink = null;
  }

  return (
    <p className="readout" aria-hidden data-saving={saving || undefined} style={{ '--n': Math.max(5, word.length), '--progress': device.progress } as CSSProperties}>
      <span
        key={ink ? tool : word}
        className={ink ? 'inked' : undefined}
        style={ink ? { backgroundImage: `linear-gradient(90deg, ${ink.map(rgbToHex).join(', ')})` } : undefined}
      >
        {word}
      </span>
    </p>
  );
}
