import { createContext } from 'react';
import type { MaterialName } from './Material';

/** What surfaces are made of, and the colours for it from dark to light. */
export interface Made {
  name: MaterialName;
  colors: readonly string[];
  moving: boolean;
}
export const Surface = createContext<Made>({ name: 'Flat', colors: [], moving: false });

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Asks the board to move over by so many pixels. */
export const MakeRoom = createContext<(left: number) => void>(() => {});
