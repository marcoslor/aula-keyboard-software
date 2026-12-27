import { createContext } from 'react';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Asks the board to move over by so many pixels. */
export const MakeRoom = createContext<(left: number) => void>(() => {});
