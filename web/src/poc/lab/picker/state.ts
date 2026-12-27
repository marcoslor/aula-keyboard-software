import { create } from 'zustand';
import { COLORWAYS, colorwaysOf, type ColorwayId } from '@/lib/colorways';
import { MODELS, MODEL_LIST, type Model, type ModelId } from '@/lib/models';
import { useStore } from '@/state/store';

/** The ways to choose a keyboard and its colour that are being tried. */
export const KINDS = [
  { id: 'wall', name: 'Wall' },
  { id: 'stage', name: 'Stage' },
  { id: 'bands', name: 'Bands' },
  { id: 'list', name: 'List' },
] as const;
export type Kind = (typeof KINDS)[number]['id'];

/** How things were, for whoever changes their mind. */
type Before = Pick<ReturnType<typeof useStore.getState>, 'mode' | 'zone' | 'room' | 'model' | 'colorway'>;

interface Picking {
  kind: Kind;
  open: boolean;
  before: Before | null;
  /** Pointed at on the wall: the room takes its colour, the keyboard doesn't. */
  peek: ColorwayId | null;
}
export const usePicking = create<Picking>(() => ({ kind: 'wall', open: false, before: null, peek: null }));

export function openPicker(): void {
  if (usePicking.getState().open) return;
  const { mode, zone, room, model, colorway } = useStore.getState();
  usePicking.setState({ open: true, peek: null, before: { mode, zone, room, model, colorway } });
  // All of the keyboard in a lit room, as plastics can't be told apart in the dark.
  useStore.setState({ mode: 'light', zone: 'keys', room: 'lit', trying: null, tryingLive: null });
}

/** Everything is as it was, except the keyboard, unless that wasn't `kept`. */
export function closePicker(kept: boolean): void {
  const { open, before } = usePicking.getState();
  if (!open || !before) return;
  if (!kept) choose(before.model, before.colorway);
  const { strips } = MODELS[useStore.getState().model];
  const { mode, room } = before;
  const zone = (before.zone === 'badge' || before.zone === 'edge') && !strips[before.zone] ? 'keys' : before.zone;
  useStore.setState({ mode, room, zone });
  usePicking.setState({ open: false, before: null, peek: null });
}

/** Another section was pressed. */
export function leaveFor(mode: Before['mode']): void {
  closePicker(true);
  if (useStore.getState().mode !== mode) useStore.getState().setMode(mode);
}

export function choose(model: ModelId, colorway?: ColorwayId): void {
  useStore.getState().useModel(model);
  if (colorway) useStore.getState().setColorway(colorway);
}

/** From the smallest to the largest. */
const BY_SIZE = [...MODEL_LIST].sort((a, b) => a.keys.length - b.keys.length || a.width - b.width);

/** A connected keyboard says which one it is, so only its colour is left to choose. */
export function useThere(): { linked: boolean; models: readonly Model[] } {
  const { model, device } = useStore();
  const linked = device.status === 'ready' || device.status === 'writing';
  return { linked, models: linked ? [MODELS[model]] : BY_SIZE };
}

/** The colour a keyboard was last seen in here, or else its first. */
export const wornBy = (m: Model, { model, colorway, shelves }: Pick<ReturnType<typeof useStore.getState>, 'model' | 'colorway' | 'shelves'>): ColorwayId =>
  m.id === model ? colorway : (shelves[m.id]?.colorway ?? colorwaysOf(m)[0].id);

export const colourName = (id: ColorwayId) => COLORWAYS[id].name;
