'use client';

import { useState, type ReactNode } from 'react';
import { EFFECTS, STRIP_MODES, effectInfo, gaugeOf } from '@/lib/effects';
import { COLORFUL, DEFAULT_PALETTE, EFFECT_PER_KEY, STRIP, STRIP_SPEEDS, type EffectParams, type RGB, type Strip, type StripId } from '@/lib/hid/protocol';
import { MODELS, stripsOf } from '@/lib/models';
import { paintsOf } from '@/lib/paints';
import { SHOWS, ShowSim, showName } from '@/lib/shows';
import { editConfig, lookOf, withLook, type Draft } from '@/state/draft';
import { levelsOf, lookName, paintIn, shining, useStore, type Live } from '@/state/store';
import { EffectLight, PaintLight, ShowLight, StripLight } from '@/ui/Preview';
import { useScenes } from '@/ui/scenes';
import { lightingOf } from '@/ui/selectors';
import { toLevels, toScreen, useTone } from '@/ui/tone';
import { GaugeBody, LiveBody, PaintBody } from './extras';
import type { Own } from './Row';

/** Everything that can be set about one light, the same way for each. */
export type LampId = 'keys' | StripId | 'looks';

export interface Choice {
  id: string;
  name: string;
  on: boolean;
  pick(): void;
  sample?: () => Draft | Live;
  art: ReactNode;
  /** What a scene does with each light. */
  parts?: Part[];
  /** People made it, so it can be renamed and deleted. */
  own?: Own;
  /** What it needs besides the light's own settings. */
  body?: ReactNode;
}
export interface Part {
  id: LampId;
  name: string;
  now: string;
  art: ReactNode;
}
export interface Dial {
  value: number;
  names: readonly string[];
  set(v: number): void;
}
export interface Ink {
  slots: readonly RGB[];
  /** Null while it shows all of them. */
  active: number | null;
  pick(slot: number): void;
  all?: () => void;
  /** Makes the active slot this colour. Strips can't. */
  mix?: (c: RGB) => void;
}
export interface Lamp {
  id: LampId;
  name: string;
  now: string;
  lit: boolean;
  art: ReactNode;
  off?: () => void;
  /** Keeps what's here as a new one. */
  make?: { name: string; act(): void };
  groups: { name: string; choices: Choice[]; make?: { name: string; act(): void } }[];
  bright: Dial | null;
  speed: Dial | null;
  ink: Ink | null;
  flip: (() => void) | null;
  done(): void;
}

const BRIGHT = ['Off', 'Low', 'Medium', 'High', 'Full'];
const SPEEDS: Record<number, string[]> = { 3: ['Slow', 'Medium', 'Fast'], 5: ['Slowest', 'Slow', 'Medium', 'Fast', 'Fastest'] };
const percents = (n: number) => Array.from({ length: n }, (_, i) => (i ? `${Math.round((i / (n - 1)) * 100)}%` : 'Off'));

/** What a whole keyboard's lights do, one by one. */
export function usePartsOf(): (d: Draft) => Part[] {
  const s = useStore();
  return (d) => {
    const { strips } = MODELS[d.model];
    return [
      { id: 'keys', name: 'Keys', now: d.config.effect ? lookName({ ...s, draft: d }) : 'Off', art: null },
      ...stripsOf(MODELS[d.model]).map((id): Part => {
        const strip = d.config.strip(id);
        return { id, name: strips[id]!, now: strip.brightness ? STRIP_MODES[strip.mode].name : 'Off', art: <StripLight dots strip={strip} /> };
      }),
    ];
  };
}

export function useLamps(): Lamp[] {
  const [fresh, setFresh] = useState<string | null>(null);
  const partsOf = usePartsOf();
  const s = useStore();
  const { draft, live, edit, endStroke, stopShow, toggleLight } = s;
  const tone = useTone();
  const { own, made } = useScenes();
  const model = MODELS[draft.model];
  const { effect } = draft.config;
  const info = effectInfo(effect);
  const params = effect >= 1 && effect <= 20 ? draft.config.effectParams(effect) : null;
  const patch = (p: Partial<EffectParams>, stroke = `params-${effect}`) => edit((d) => editConfig(d, (c) => c.setEffectParams(effect, { ...c.effectParams(effect), ...p })), stroke);
  const painted = effect === EFFECT_PER_KEY ? paintIn(draft, s.paints, tone) : undefined;
  const levels = model.levels === 5 ? BRIGHT : percents(model.levels);

  // Dark is off, whichever way one gets there.
  const dial = (id: 'keys' | StripId, lit: boolean, value: number, names: readonly string[], put: (v: number) => void): Dial => ({
    value: lit ? value : 0,
    names,
    set(v) {
      if (!v) return void (lit && toggleLight(id));
      if (!lit) toggleLight(id);
      put(v);
    },
  });

  const keysLit = live !== null || effect !== 0;
  const keys: Lamp = {
    id: 'keys',
    name: 'Keys',
    now: live ? showName(live.id) : effect ? lookName(s) : 'Off',
    lit: keysLit,
    art: live ? <ShowLight dots model={draft.model} id={live.id} seed={7} /> : <EffectLight dots model={draft.model} lighting={lightingOf(draft)} seed={7} />,
    off: () => keysLit && toggleLight('keys'),
    groups: [
      {
        name: 'Effects',
        choices: EFFECTS.map((e, i) => ({
          id: `e${e.id}`,
          name: e.name,
          on: !live && e.id === effect,
          pick() {
            stopShow();
            if (e.id !== useStore.getState().draft.config.effect) edit((d) => editConfig(d, (c) => (c.effect = e.id)));
          },
          sample: () => editConfig(draft, (c) => (c.effect = e.id)),
          art: <EffectLight dots model={draft.model} lighting={lightingOf(draft, e.id)} seed={i + 1} />,
        })),
      },
      {
        name: 'Live',
        choices: SHOWS.map(({ id, name }, i) => ({
          id: `l${id}`,
          name,
          on: live?.id === id,
          pick: () => s.startShow(id),
          sample: () => ({ id, show: new ShowSim(model, id, () => useStore.getState().showSettings, 5) }),
          art: <ShowLight dots model={draft.model} id={id} seed={i + 1} />,
          body: <LiveBody />,
        })),
      },
      {
        name: 'Painted',
        make: { name: 'New paint', act: () => s.usePaint(s.addPaint('Yours', new Map()), new Map()) },
        choices: [
          ...(!painted && draft.keyColors.size > 0 ? [{ id: undefined, name: 'From your keyboard', colors: draft.keyColors, mine: false }] : []),
          ...s.paints.map((p) => ({ id: p.id, name: p.name || 'Unnamed', colors: new Map(p.colors) as ReadonlyMap<number, RGB>, mine: true })).reverse(),
          ...paintsOf(model).map((p) => ({ id: p.id, name: p.name, colors: levelsOf(p, tone), mine: false })),
        ].map(({ id, name, colors, mine }) => ({
          id: `p${id}`,
          name,
          on: !live && effect === EFFECT_PER_KEY && painted === id,
          pick: () => s.usePaint(id, colors),
          sample: () => ({ ...editConfig(draft, (c) => (c.effect = EFFECT_PER_KEY)), keyColors: colors }),
          art: <PaintLight dots model={draft.model} colors={colors} />,
          own: mine && id ? { name, rename: (n: string) => s.renamePaint(id, n), remove: () => s.deletePaint(id) } : undefined,
          body: <PaintBody />,
        })),
      },
    ],
    bright: live
      ? { value: s.showSettings.brightness + 1, names: ['Off', '20%', '40%', '60%', '80%', 'Full'], set: (v) => (v ? s.set({ showSettings: { ...s.showSettings, brightness: v - 1 } }) : stopShow()) }
      : dial('keys', keysLit, params?.brightness ?? draft.config.paintBrightness, levels, (v) =>
          edit((d) => editConfig(d, (c) => {
            if (c.effect >= 1 && c.effect <= 20) c.setEffectParams(c.effect, { ...c.effectParams(c.effect), brightness: v });
            else c.paintBrightness = v;
          }), 'bright'),
        ),
    speed: live?.id === 'clock' ? null : live
      ? { value: s.showSettings.speed, names: SPEEDS[5], set: (speed) => s.set({ showSettings: { ...s.showSettings, speed } }) }
      : params && info.speed
        ? { value: params.speed, names: SPEEDS[5], set: (speed) => patch({ speed }) }
        : null,
    ink:
      !live && params && info.color
        ? {
            slots: DEFAULT_PALETTE.map((_, slot) => toScreen(tone, draft.palette.get(effect, slot))),
            active: params.slot === COLORFUL ? null : params.slot,
            pick: (slot) => patch({ slot }),
            all: () => patch({ slot: COLORFUL }),
            mix: (c) =>
              edit((d) => {
                const at = d.config.effectParams(effect).slot;
                const slot = at === COLORFUL ? 0 : at;
                const palette = d.palette.clone();
                palette.set(effect, slot, toLevels(tone, c));
                return { ...editConfig(d, (x) => x.setEffectParams(effect, { ...x.effectParams(effect), slot })), palette };
              }, `mix-${effect}`),
          }
        : null,
    flip: !live && params && info.reversible ? () => patch({ reverse: !params.reverse }) : null,
    done: endStroke,
  };

  const strips = stripsOf(model).map((id): Lamp => {
    const strip = draft.config.strip(id);
    const mode = STRIP_MODES[strip.mode];
    const change = (p: Partial<Strip>) => edit((d) => editConfig(d, (c) => c.setStrip(id, { ...c.strip(id), ...p })), `strip-${id}`);
    const badge = id === 'badge' && model.gauge;
    const battery = badge && s.gauge === 'on';
    const lit = strip.mode !== STRIP.off && strip.brightness > 0;
    return {
      id,
      name: model.strips[id]!,
      now: battery ? 'Battery' : lit ? mode.name : 'Off',
      lit: lit || battery,
      art: <StripLight dots strip={strip} />,
      off: () => lit && toggleLight(id),
      groups: [
        {
          name: 'Effects',
          choices: [
            ...STRIP_MODES.filter((m) => m.id !== STRIP.off).map((m): Choice => {
              const as = shining({ ...strip, mode: m.id });
              return {
                id: `${id}${m.id}`,
                name: m.name,
                on: !battery && lit && m.id === strip.mode,
                pick() {
                  if (battery) s.set({ gauge: 'left' });
                  change(as);
                },
                sample: () => editConfig(draft, (c) => c.setStrip(id, as)),
                art: <StripLight dots strip={as} />,
                body: badge && s.gauge === 'left' ? <GaugeBody /> : undefined,
              };
            }),
            ...(badge ? [{ id: 'gauge', name: 'Battery', on: battery, pick: () => s.set({ gauge: 'on' }), art: <StripLight dots strip={gaugeOf(s.device.battery)} />, body: <GaugeBody /> }] : []),
          ],
        },
      ],
      bright: battery ? null : dial(id, lit, strip.brightness, BRIGHT, (brightness) => change({ brightness })),
      speed: !battery && lit && mode.speed ? { value: strip.speed, names: SPEEDS[STRIP_SPEEDS], set: (speed) => change({ speed }) } : null,
      ink: !battery && lit && mode.color ? { slots: DEFAULT_PALETTE.map((c) => toScreen(tone, c)), active: strip.color, pick: (color) => change({ color }) } : null,
      flip: null,
      done: endStroke,
    };
  });

  const look = lookOf(draft);
  // Two can look the same, so the one that was chosen comes first.
  const here = live ? undefined : (own.find((l) => l.id === s.scene && l.look === look) ?? [...own, ...made].find((x) => x.look === look));
  // Chosen, and changed since.
  const changed = here || live ? undefined : own.find((l) => l.id === s.scene);
  const looks: Lamp = {
    id: 'looks',
    name: 'Scenes',
    now: here?.name ?? (changed ? `${changed.name}, changed` : 'Not saved yet'),
    lit: true,
    art: null,
    make: { name: 'Save as a new scene', act: () => setFresh(s.addLook(here?.name)) },
    groups: [
      { name: 'Yours', list: [...own].reverse(), mine: true, make: changed && { name: `Update ${changed.name}`, act: () => s.updateLook(changed.id) } },
      { name: 'Ready-made', list: made, mine: false },
    ].filter((g) => g.list.length).map(({ name, list, mine, make }) => ({
      name,
      make,
      choices: list.map((x, i) => ({
        id: x.id,
        name: x.name,
        on: x.id === here?.id,
        pick() {
          if (mine) return s.useLook(x.id);
          s.set({ scene: null });
          stopShow();
          edit((d) => withLook(d, x.draft));
        },
        parts: partsOf(x.draft),
        sample: () => withLook(draft, x.draft),
        art: <EffectLight dots model={draft.model} lighting={lightingOf(x.draft)} seed={i + 1} />,
        own: mine
          ? {
              name: x.name,
              fresh: x.id === fresh,
              items: x.look === look ? [] : [{ name: 'Replace with these lights', icon: 'update' as const, onClick: () => (s.updateLook(x.id), s.set({ scene: x.id })) }],
              rename: (n: string) => s.renameLook(x.id, n),
              remove: () => (setFresh(null), s.deleteLook(x.id)),
            }
          : undefined,
      })),
    })),
    bright: null,
    speed: null,
    ink: null,
    flip: null,
    done: endStroke,
  };
  return [keys, ...strips, looks];
}
