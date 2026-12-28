import { create } from 'zustand';
import type { ColorwayId } from '@/lib/colorways';
import { MODELS, MODEL_LIST, type Model, type ModelId } from '@/lib/models';
import { useStore } from '@/state/store';

/** How things were, for whoever changes their mind. */
type Before = Pick<ReturnType<typeof useStore.getState>, 'mode' | 'zone' | 'room' | 'model' | 'colorway'>;

/** Whether somebody is choosing their keyboard. */
export const usePicking = create<{ before: Before | null }>(() => ({ before: null }));

export function openPicker(): void {
  if (usePicking.getState().before) return;
  const { mode, zone, room, model, colorway } = useStore.getState();
  usePicking.setState({ before: { mode, zone, room, model, colorway } });
  // All of the keyboard in a lit room, as plastics can't be told apart in the dark.
  useStore.setState({ mode: 'light', zone: 'keys', room: 'lit', trying: null, tryingLive: null });
}

/** Everything is as it was, except the keyboard, unless that wasn't `kept`. */
export function closePicker(kept: boolean): void {
  const { before } = usePicking.getState();
  if (!before) return;
  if (!kept) choose(before.model, before.colorway);
  const { strips } = MODELS[useStore.getState().model];
  const { mode, room } = before;
  const zone = (before.zone === 'badge' || before.zone === 'edge') && !strips[before.zone] ? 'keys' : before.zone;
  useStore.setState({ mode, room, zone });
  usePicking.setState({ before: null });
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
