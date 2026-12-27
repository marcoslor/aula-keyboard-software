import { Anybody, Big_Shoulders, Doto, Google_Sans_Flex, Mona_Sans, Martian_Mono, Saira } from 'next/font/google';

const mona = Mona_Sans({ subsets: ['latin'], axes: ['wdth'], preload: false });
const flex = Google_Sans_Flex({ subsets: ['latin'], axes: ['wdth', 'ROND'], preload: false, adjustFontFallback: false });
const anybody = Anybody({ subsets: ['latin'], axes: ['wdth'], preload: false });
const saira = Saira({ subsets: ['latin'], axes: ['wdth'], preload: false });
const shoulders = Big_Shoulders({ subsets: ['latin'], preload: false, adjustFontFallback: false });
const martian = Martian_Mono({ subsets: ['latin'], axes: ['wdth'], preload: false });
const doto = Doto({ subsets: ['latin'], axes: ['ROND'], preload: false, adjustFontFallback: false });

export interface Face {
  id: string;
  name: string;
  /** For everything, or only for small text when names have their own. */
  text?: string;
  names?: string;
  settings?: string;
  /** How tall small letters are, to compare all of them at about the same size. */
  adjust?: number;
  /** Letters too wide for the room there is. */
  narrow?: boolean;
}

/** Typefaces being tried on the layout. */
export const FACES: readonly Face[] = [
  { id: 'archivo', name: 'Archivo (now)' },
  { id: 'mona', name: 'Mona Sans', text: mona.style.fontFamily },
  { id: 'round', name: 'Google Sans Flex, rounded', text: flex.style.fontFamily, settings: "'ROND' 100" },
  { id: 'anybody', name: 'Anybody', text: anybody.style.fontFamily },
  { id: 'saira', name: 'Saira', text: saira.style.fontFamily },
  { id: 'shoulders', name: 'Big Shoulders + Archivo', names: shoulders.style.fontFamily, adjust: 0.6 },
  { id: 'martian', name: 'Martian Mono', text: martian.style.fontFamily, adjust: 0.46, narrow: true },
  { id: 'doto', name: 'Doto + Archivo', names: doto.style.fontFamily, settings: "'ROND' 0" },
];
