/** The colour versions AULA sells, and the interface palette each one brings. */

import type { Key, Layout, Tone } from './layout';
import type { Model, ModelId } from './models';

export type ColorwayId =
  | 'sky' | 'salt' | 'cool' | 'sea' | 'dusk' | 'iris' | 'frost' | 'paper' | 'glacier' | 'graphite'
  | 'tide' | 'blush' | 'violet' | 'coral' | 'oasis' | 'mint' | 'marine' | 'cedar' | 'night' | 'verdant' | 'amber' | 'rose' | 'honey' | 'marigold' | 'dawn' | 'shine';

/** Two colours, like a print: everything is ink on the field, or cut out of ink. */
interface UiPalette {
  /** The room around the keyboard. */
  field: string;
  /** Words, and whatever is chosen. */
  ink: string;
  /** Things to press that need a shape of their own. */
  well: string;
  /** The giant readout behind the keyboard. */
  ghost: string;
}

export interface Colorway {
  id: ColorwayId;
  name: string;
  /** The keyboards sold in it. */
  on: readonly ModelId[];
  /**
   * Letters on the tops are a second plastic or dye, and never let light through.
   * Those on the fronts are clear, and glow in the colour of the LED.
   */
  caps: Record<Tone, { cap: string; legend: string }>;
  /** Keys that go with another group in this version, by code. */
  tones?: Readonly<Partial<Record<string, Tone>>>;
  /** Caps that fade from row to row: the colour of six rows, far to near. Replaces `cap`. */
  fade?: readonly string[];
  /** Legends on the front of the caps let the LED through; the tops are blank. */
  frontPrint?: boolean;
  /** Letters on the tops are clear, and glow in the colour of the LED. */
  clearTops?: boolean;
  /** `top` is the part around the keys, `bottom` the rest of it. */
  case: { top: string; bottom: string; plate: string; badge: string; logo: string; bar: string; /** How much light gets out through it, 0–1. */ leak: number };
  knob?: { ring: string; cap: string };
  /** A dark case, which needs more light to be seen in a dark room. */
  dark?: boolean;
  /** How much LED light passes through the plastic, 0–1. */
  translucency: number;
  lit: UiPalette;
  dim: UiPalette;
}

type Case = Colorway['case'];
// The cases come in the same few plastics.
const WHITE_CASE: Case = { top: '#f4f3f2', bottom: '#efeeec', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#33363b', leak: 0.45 };
const BLACK_CASE: Case = { top: '#29292c', bottom: '#1f1f22', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#4a4d52', leak: 0.05 };
/** Smoked: a little of the light gets out all around. */
const SMOKED_CASE: Case = { top: '#2b2a2e', bottom: '#1d1c20', plate: '#26262a', badge: '#17171a', logo: '#f1f1f1', bar: '#5d6b78', leak: 0.22 };
const WHITE_KNOB = { ring: '#c6c9cc', cap: '#f6f6f6' };
const BLACK_KNOB = { ring: '#595c60', cap: '#151516' };
/** Blank tops all have the same colours, and the fade does the rest. */
const plain = (cap: string, legend: string): Colorway['caps'] => ({ alpha: { cap, legend }, mod: { cap, legend }, accent: { cap, legend } });

export const COLORWAYS: Record<ColorwayId, Colorway> = {
  sky: {
    id: 'sky',
    name: 'Blue Gradient',
    on: ['f87pro'],
    caps: {
      alpha: { cap: '#a6cfec', legend: '#1f5586' },
      mod: { cap: '#a6cfec', legend: '#1f5586' },
      accent: { cap: '#a6cfec', legend: '#1f5586' },
    },
    // Sampled from the maker's top-down photo.
    fade: ['#dcf2fd', '#c5e4f8', '#b3d7f1', '#9ac5e6', '#86b4db', '#73a9d6'],
    frontPrint: true,
    case: { top: '#f6f7f9', bottom: '#eceef1', plate: '#c3c6cc', badge: '#8e9195', logo: '#17191b', bar: '#5a5e63', leak: 0.6 },
    translucency: 0.34,
    lit: { field: '#2a6cb3', ink: '#ffffff', well: '#1e5897', ghost: '#4a8cd2' },
    dim: { field: '#071722', ink: '#d9eefb', well: '#112c3e', ghost: '#16384d' },
  },
  salt: {
    id: 'salt',
    name: 'Salt White Blue',
    on: ['f87pro', 'f87'],
    caps: {
      alpha: { cap: '#f1efe9', legend: '#6ea9ea' },
      mod: { cap: '#b9d8ee', legend: '#ffffff' },
      accent: { cap: '#649fe2', legend: '#ffffff' },
    },
    case: { top: '#f4f5f7', bottom: '#e6e9ed', plate: '#c3c6cc', badge: '#8d9196', logo: '#4d5156', bar: '#24272b', leak: 0.6 },
    translucency: 0.42,
    lit: { field: '#83b9f3', ink: '#0b2947', well: '#a6d0fa', ghost: '#ffffff' },
    dim: { field: '#0a1a2c', ink: '#d6e8fb', well: '#16324e', ghost: '#1c3b5c' },
  },
  cool: {
    id: 'cool',
    name: 'Cool Black',
    on: ['f87pro', 'f87'],
    dark: true,
    caps: {
      alpha: { cap: '#262c4c', legend: '#f3b52c' },
      mod: { cap: '#1e1f22', legend: '#f3b52c' },
      accent: { cap: '#f0a724', legend: '#1f1a10' },
    },
    case: { top: '#303135', bottom: '#1b1c1f', plate: '#17181a', badge: '#232427', logo: '#f1f1f1', bar: '#5d6b78', leak: 0.06 },
    translucency: 0.1,
    lit: { field: '#f2ab2a', ink: '#1b1509', well: '#f9c862', ghost: '#1b1509' },
    dim: { field: '#0b0c15', ink: '#f7e3b8', well: '#1d203a', ghost: '#2a2513' },
  },
  // The F75, sampled from reviewers' photos.
  sea: {
    id: 'sea',
    name: 'Sea Salt Blue',
    on: ['f75'],
    caps: {
      alpha: { cap: '#f0f0ed', legend: '#9dc0ea' },
      mod: { cap: '#b4d3e4', legend: '#f8fcfe' },
      accent: { cap: '#83acdc', legend: '#f8fcfe' },
    },
    case: { top: '#f2f0eb', bottom: '#aed3e8', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#3a3d42', leak: 0.35 },
    knob: { ring: '#9dbccd', cap: '#f4f2ee' },
    translucency: 0.36,
    lit: { field: '#8fb3ec', ink: '#10244a', well: '#b1ccf6', ghost: '#ffffff' },
    dim: { field: '#0b1527', ink: '#dbe7fb', well: '#182a47', ghost: '#20365c' },
  },
  dusk: {
    id: 'dusk',
    name: 'Navy and Yellow',
    on: ['f75', 'f108'],
    dark: true,
    caps: {
      alpha: { cap: '#2a2b39', legend: '#d3943f' },
      mod: { cap: '#18191b', legend: '#c99a58' },
      accent: { cap: '#f0a127', legend: '#1d160a' },
    },
    case: { top: '#1f1f21', bottom: '#19191b', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#333438', leak: 0.05 },
    knob: { ring: '#595c60', cap: '#151516' },
    translucency: 0.08,
    lit: { field: '#f2ab2a', ink: '#1b1509', well: '#f9c862', ghost: '#1b1509' },
    dim: { field: '#0b0c15', ink: '#f7e3b8', well: '#1d203a', ghost: '#2a2513' },
  },
  // The F99, sampled from its shop and review photos.
  iris: {
    id: 'iris',
    name: 'White, Blue and Purple',
    on: ['f99', 'f108'],
    caps: {
      alpha: { cap: '#f4f2f3', legend: '#43c0e6' },
      mod: { cap: '#8ab7ea', legend: '#ffffff' },
      accent: { cap: '#a79de4', legend: '#ffffff' },
    },
    case: { top: '#f5f5f5', bottom: '#f3f3f3', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#4f5457', leak: 0.45 },
    translucency: 0.36,
    lit: { field: '#a7a1ec', ink: '#181443', well: '#c3bff6', ghost: '#ffffff' },
    dim: { field: '#0f0d21', ink: '#e4e1fb', well: '#221e42', ghost: '#2f2a5a' },
  },
  frost: {
    id: 'frost',
    name: 'White, Grey and Navy',
    on: ['f75', 'f99pro', 'f65', 'f108', 'f99'],
    caps: {
      alpha: { cap: '#f4f4f3', legend: '#10151f' },
      mod: { cap: '#c2d0d8', legend: '#10182a' },
      accent: { cap: '#131b2d', legend: '#f5f5f5' },
    },
    case: { top: '#f5f5f4', bottom: '#f0f0ee', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#33363b', leak: 0.45 },
    knob: { ring: '#c6c9cc', cap: '#f6f6f6' },
    translucency: 0.36,
    lit: { field: '#c3d5df', ink: '#101a2d', well: '#dbe7ee', ghost: '#ffffff' },
    dim: { field: '#0b1119', ink: '#dfe9ef', well: '#1a2632', ghost: '#253443' },
  },
  paper: {
    id: 'paper',
    name: 'White, Grey and Black',
    on: ['f99', 'f99pro'],
    caps: {
      alpha: { cap: '#f5f4f2', legend: '#141414' },
      mod: { cap: '#cdcac6', legend: '#1a1a1a' },
      accent: { cap: '#232423', legend: '#f4f4f4' },
    },
    case: { top: '#ebeae7', bottom: '#e8e7e4', plate: '#cfd0d0', badge: '#8d9196', logo: '#4d5156', bar: '#33363b', leak: 0.45 },
    knob: WHITE_KNOB,
    translucency: 0.34,
    lit: { field: '#d9d6d1', ink: '#191918', well: '#eceae6', ghost: '#ffffff' },
    dim: { field: '#0f0f0f', ink: '#ecebe8', well: '#242423', ghost: '#302f2e' },
  },
  glacier: {
    id: 'glacier',
    name: 'White, Black and Ice Blue',
    on: ['f99', 'f108'],
    dark: true,
    caps: {
      alpha: { cap: '#f2f0f3', legend: '#2c2e34' },
      mod: { cap: '#2f3034', legend: '#7fd3e2' },
      accent: { cap: '#a8cdf0', legend: '#2a3a4b' },
    },
    case: { top: '#2b2b2e', bottom: '#242427', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#4a4d52', leak: 0.05 },
    translucency: 0.3,
    lit: { field: '#a1ccf0', ink: '#0d1620', well: '#c1def7', ghost: '#ffffff' },
    dim: { field: '#0a0f14', ink: '#d8ebfb', well: '#17222d', ghost: '#213242' },
  },
  graphite: {
    id: 'graphite',
    name: 'Graphite Gradient',
    on: ['f99', 'f87pro', 'f75', 'f99pro', 'f65', 'f108'],
    dark: true,
    caps: {
      alpha: { cap: '#6b6b6b', legend: '#ffffff' },
      mod: { cap: '#6b6b6b', legend: '#ffffff' },
      accent: { cap: '#6b6b6b', legend: '#ffffff' },
    },
    fade: ['#949492', '#7c7c7a', '#6f6f6e', '#616263', '#434849', '#363b3d'],
    frontPrint: true,
    case: { top: '#3d4042', bottom: '#2a2e30', plate: '#b9bbbd', badge: '#232427', logo: '#f1f1f1', bar: '#4a4d52', leak: 0.05 },
    knob: BLACK_KNOB,
    translucency: 0.1,
    lit: { field: '#8e9297', ink: '#0e1012', well: '#abafb3', ghost: '#c0c4c8' },
    dim: { field: '#0b0c0e', ink: '#e6e8ea', well: '#1d2023', ghost: '#2a2e32' },
  },
  // Sampled from the straight-down photos in AULA's own shop, key by key.
  tide: {
    id: 'tide',
    name: 'White to Blue',
    on: ['f75', 'f99pro', 'f65', 'f108'],
    caps: plain('#b6d1ed', '#ffffff'),
    fade: ['#ece9e7', '#c9dcec', '#b6d1ed', '#a3c5ee', '#96b9ea', '#86ade2'],
    frontPrint: true,
    case: WHITE_CASE,
    knob: WHITE_KNOB,
    translucency: 0.34,
    lit: { field: '#9cc6f2', ink: '#0c2646', well: '#bbd9f8', ghost: '#ffffff' },
    dim: { field: '#081726', ink: '#dcecfc', well: '#15304b', ghost: '#1b3c5d' },
  },
  blush: {
    id: 'blush',
    name: 'Black to Pink',
    on: ['f87pro', 'f75', 'f99pro'],
    dark: true,
    caps: plain('#b5747f', '#ffffff'),
    fade: ['#34353c', '#574c52', '#84606e', '#b5747f', '#de8a96', '#f3b2bc'],
    frontPrint: true,
    case: SMOKED_CASE,
    knob: BLACK_KNOB,
    translucency: 0.2,
    lit: { field: '#ef8fa0', ink: '#2c0f18', well: '#f7b1bd', ghost: '#ffffff' },
    dim: { field: '#150a0f', ink: '#fbdfe4', well: '#301822', ghost: '#42202d' },
  },
  violet: {
    id: 'violet',
    name: 'Purple to Black',
    on: ['f87pro'],
    dark: true,
    caps: plain('#675a78', '#ffffff'),
    fade: ['#8c6893', '#776188', '#675a78', '#4b4758', '#2d2735', '#23202a'],
    frontPrint: true,
    case: SMOKED_CASE,
    translucency: 0.14,
    lit: { field: '#8a6a9c', ink: '#ffffff', well: '#735686', ghost: '#a98bbb' },
    dim: { field: '#0f0b15', ink: '#eadff2', well: '#251a33', ghost: '#352648' },
  },
  coral: {
    id: 'coral',
    name: 'White, Ice Blue and Orange',
    on: ['f87pro'],
    caps: {
      alpha: { cap: '#f1efee', legend: '#e2542f' },
      mod: { cap: '#dbeaf4', legend: '#e2643f' },
      accent: { cap: '#ec5f35', legend: '#fff6f2' },
    },
    case: { ...WHITE_CASE, plate: '#c3c6cc', leak: 0.6 },
    translucency: 0.38,
    lit: { field: '#f4784f', ink: '#2b0d04', well: '#f99a78', ghost: '#ffffff' },
    dim: { field: '#160b07', ink: '#fde3d9', well: '#321a11', ghost: '#472417' },
  },
  oasis: {
    id: 'oasis',
    name: 'White, Black and Green',
    on: ['f87pro'],
    caps: {
      alpha: { cap: '#eeeeed', legend: '#161616' },
      mod: { cap: '#373839', legend: '#e4e6e2' },
      accent: { cap: '#95c068', legend: '#14210a' },
    },
    case: { ...WHITE_CASE, plate: '#c3c6cc', leak: 0.6 },
    translucency: 0.3,
    lit: { field: '#a3cc78', ink: '#14210a', well: '#bedd9c', ghost: '#ffffff' },
    dim: { field: '#0c1207', ink: '#e6f3d8', well: '#1f2c13', ghost: '#2d3f1c' },
  },
  marine: {
    id: 'marine',
    name: 'White, Navy and Steel Blue',
    on: ['f87pro'],
    caps: {
      alpha: { cap: '#efeff1', legend: '#33363f' },
      mod: { cap: '#474a52', legend: '#e3e6ec' },
      accent: { cap: '#748bab', legend: '#f2f6ff' },
    },
    case: { ...WHITE_CASE, plate: '#c3c6cc', leak: 0.6 },
    translucency: 0.32,
    lit: { field: '#7f98ba', ink: '#0b1526', well: '#9db1cd', ghost: '#ffffff' },
    dim: { field: '#0b0f17', ink: '#dfe7f3', well: '#1c2636', ghost: '#28364c' },
  },
  mint: {
    id: 'mint',
    name: 'Black and Mint',
    on: ['f87pro'],
    dark: true,
    caps: {
      alpha: { cap: '#1c2122', legend: '#7fe0c9' },
      mod: { cap: '#3d455f', legend: '#a8d5d9' },
      accent: { cap: '#71dbc1', legend: '#0f211d' },
    },
    case: { ...SMOKED_CASE, top: '#1d201f', bottom: '#141715', leak: 0.05 },
    translucency: 0.1,
    lit: { field: '#72dbc1', ink: '#0b211c', well: '#9be8d5', ghost: '#0b211c' },
    dim: { field: '#08110f', ink: '#d3f6ee', well: '#152b27', ghost: '#1d3d37' },
  },
  cedar: {
    id: 'cedar',
    name: 'Cream, Purple and Green',
    on: ['f75'],
    caps: {
      alpha: { cap: '#d1c3ba', legend: '#5a5254' },
      mod: { cap: '#9397aa', legend: '#e9e6ee' },
      accent: { cap: '#73837c', legend: '#e6ebe6' },
    },
    case: { ...WHITE_CASE, top: '#b8ada6', bottom: '#7b8093', leak: 0.2 },
    knob: { ring: '#8a8078', cap: '#c9bdb5' },
    translucency: 0.24,
    lit: { field: '#8d93ab', ink: '#14162a', well: '#a9aec1', ghost: '#e5dbd3' },
    dim: { field: '#100e10', ink: '#eee6e0', well: '#262328', ghost: '#363238' },
  },
  night: {
    id: 'night',
    name: 'White, Ice Blue and Navy, Black Case',
    on: ['f75'],
    dark: true,
    caps: {
      alpha: { cap: '#f4f3f0', legend: '#1d1d18' },
      mod: { cap: '#c6ccd0', legend: '#262c33' },
      accent: { cap: '#2b2a37', legend: '#e4e5ea' },
    },
    case: BLACK_CASE,
    knob: BLACK_KNOB,
    translucency: 0.36,
    lit: { field: '#a9bfcc', ink: '#0d1420', well: '#c2d3dd', ghost: '#e9f1f5' },
    dim: { field: '#0a0d12', ink: '#dfe9ef', well: '#1a222b', ghost: '#25303c' },
  },
  verdant: {
    id: 'verdant',
    name: 'White, Black and Green, Black Case',
    on: ['f99pro'],
    dark: true,
    caps: {
      alpha: { cap: '#f2f0ef', legend: '#262523' },
      mod: { cap: '#343636', legend: '#c4c9ad' },
      accent: { cap: '#8eae5e', legend: '#1a290b' },
    },
    case: BLACK_CASE,
    knob: BLACK_KNOB,
    translucency: 0.3,
    lit: { field: '#8fb35c', ink: '#10190a', well: '#abc880', ghost: '#10190a' },
    dim: { field: '#0a0e07', ink: '#e2efd0', well: '#1b2611', ghost: '#293719' },
  },
  amber: {
    id: 'amber',
    name: 'Grey, Black and Yellow',
    on: ['f108'],
    dark: true,
    caps: {
      alpha: { cap: '#aeadab', legend: '#1f1f20' },
      mod: { cap: '#3a3c40', legend: '#f0f0f0' },
      accent: { cap: '#ecc068', legend: '#2a1d05' },
    },
    case: BLACK_CASE,
    translucency: 0.22,
    lit: { field: '#ecc068', ink: '#1f1503', well: '#f4d391', ghost: '#1f1503' },
    dim: { field: '#100d08', ink: '#f8ebce', well: '#2a2214', ghost: '#3b301c' },
  },
  rose: {
    id: 'rose',
    name: 'Pink Gradient',
    on: ['f108'],
    caps: plain('#f0d0d8', '#ffffff'),
    fade: ['#eadee2', '#ecd5db', '#f0d0d8', '#f8cfda', '#f7bccb', '#f39aaf'],
    frontPrint: true,
    case: { ...WHITE_CASE, top: '#f4cbd6', bottom: '#f0bfcc', badge: '#5a4a50', logo: '#ffe9f0' },
    translucency: 0.4,
    lit: { field: '#f4b3c4', ink: '#3a1120', well: '#fad0db', ghost: '#ffffff' },
    dim: { field: '#180b11', ink: '#fbe3ea', well: '#331a25', ghost: '#472533' },
  },
  honey: {
    id: 'honey',
    name: 'Yellow and Black',
    on: ['f65'],
    dark: true,
    caps: {
      alpha: { cap: '#eea92c', legend: '#2a2417' },
      mod: { cap: '#39393b', legend: '#f2f2f2' },
      accent: { cap: '#39393b', legend: '#f2f2f2' },
    },
    case: BLACK_CASE,
    translucency: 0.2,
    lit: { field: '#f0ab2e', ink: '#1c1404', well: '#f7c668', ghost: '#1c1404' },
    dim: { field: '#0e0c08', ink: '#f9e8c4', well: '#28210f', ghost: '#3a2f14' },
  },
  marigold: {
    id: 'marigold',
    name: 'White, Black and Yellow',
    on: ['f65'],
    caps: {
      alpha: { cap: '#f4f4f3', legend: '#e8942c' },
      mod: { cap: '#383b38', legend: '#f0f0f0' },
      accent: { cap: '#f2a83c', legend: '#fffaf0' },
    },
    tones: { Enter: 'mod' },
    case: WHITE_CASE,
    translucency: 0.34,
    lit: { field: '#f7b95a', ink: '#221503', well: '#fbd08f', ghost: '#ffffff' },
    dim: { field: '#110d07', ink: '#faebd0', well: '#2b2113', ghost: '#3d2f1a' },
  },
  dawn: {
    id: 'dawn',
    name: 'White to Grey',
    on: ['f65'],
    dark: true,
    caps: plain('#bbbec5', '#ffffff'),
    fade: ['#fbfbfc', '#e5e6eb', '#bbbec5', '#8a9197', '#717c82', '#646d72'],
    frontPrint: true,
    case: { ...BLACK_CASE, top: '#353738', bottom: '#2a2c2d' },
    translucency: 0.3,
    lit: { field: '#b9bec4', ink: '#101316', well: '#d0d4d8', ghost: '#ffffff' },
    dim: { field: '#0b0d0e', ink: '#e7eaec', well: '#1e2225', ghost: '#2c3135' },
  },
  shine: {
    id: 'shine',
    name: 'Graphite Gradient, Clear Letters',
    on: ['f65pro'],
    dark: true,
    caps: plain('#545556', '#ffffff'),
    fade: ['#a0a0a0', '#8a8a8a', '#6b6c6d', '#48494a', '#2b2c2d', '#18191a'],
    clearTops: true,
    case: BLACK_CASE,
    knob: BLACK_KNOB,
    translucency: 0.08,
    lit: { field: '#8a8d91', ink: '#0c0d0f', well: '#a5a8ab', ghost: '#c4c6c9' },
    dim: { field: '#0a0b0c', ink: '#e6e8ea', well: '#1b1d1f', ghost: '#282b2e' },
  },
};

/** What a keyboard is sold in, the best known first. */
export const colorwaysOf = ({ id }: Pick<Model, 'id'>): readonly Colorway[] => Object.values(COLORWAYS).filter((c) => c.on.includes(id));

/** Which group a key's cap goes with. */
export const toneIn = ({ tones }: Colorway, { code, tone }: Key): Tone => tones?.[code] ?? tone;

const channel = (hex: string, n: number) => parseInt(hex.slice(1 + n * 2, 3 + n * 2), 16);

/** The colour somewhere along a fade, 0 for its first row and 1 for its last. */
function along(fade: readonly string[], t: number): [number, number, number] {
  const at = Math.min(1, Math.max(0, t)) * (fade.length - 1);
  const i = Math.min(fade.length - 2, Math.floor(at));
  return [0, 1, 2].map((n) => channel(fade[i], n) + (channel(fade[i + 1], n) - channel(fade[i], n)) * (at - i)) as [number, number, number];
}

/** The cap colour at a depth in key rows, 0 at the back edge and 6 at the front. */
export const fadeAt = (fade: readonly string[], y: number) => along(fade, (y - 0.5) / (fade.length - 1));

/** The colour of each row of a keyboard. One with fewer rows still goes all the way. */
export function fadeOf(fade: readonly string[], { keys }: Layout): ReadonlyMap<number, string> {
  const rows = [...new Set(keys.map((k) => k.row))].sort();
  return new Map(rows.map((row, i) => [row, `#${along(fade, i / (rows.length - 1)).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`]));
}
