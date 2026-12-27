/**
 * Animations the keyboard doesn't have. They run on the computer, which sends
 * them picture by picture, so they can do what the ones inside can't: know the
 * time, write words, or play a game.
 */

import type { RGB } from './hid/protocol';
import type { Layout } from './layout';

export const SHOWS = [
  { id: 'fire', name: 'Fire' },
  { id: 'storm', name: 'Storm' },
  { id: 'reef', name: 'Reef' },
  { id: 'fireworks', name: 'Fireworks' },
  { id: 'code', name: 'Code rain' },
  { id: 'lava', name: 'Lava' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'radar', name: 'Radar' },
  { id: 'tennis', name: 'Tennis' },
  { id: 'life', name: 'Life' },
  { id: 'clock', name: 'Clock' },
  { id: 'message', name: 'Message' },
] as const;
export type ShowId = (typeof SHOWS)[number]['id'];
export const showName = (id: ShowId): string => SHOWS.find((s) => s.id === id)!.name;

/** What someone chose about it. */
export interface ShowSettings {
  /** 0–4 */
  brightness: number;
  /** 0–4 */
  speed: number;
  /** What Message says. */
  text: string;
}

/** One playing: how it looks now, and what makes it go on. */
export interface Playing {
  /** 0–1 per channel, in the layout's order. */
  readonly out: Float32Array;
  /** Goes up with every new picture. */
  readonly version: number;
  step(dt: number): void;
  /** A key went down. */
  press(index: number): void;
}

/** A key's middle: across in key units, and down in rows, the F row being 0. */
interface Spot {
  x: number;
  y: number;
}

interface Stage {
  spots: readonly Spot[];
  width: number;
  /** The first row there is: the smallest keyboards have no F row. */
  top: number;
  layout: Layout;
  /** Anywhere from 0 to 1. */
  random(): number;
  /** The time of day, to show it. */
  now(): Date;
  text(): string;
  /** Adds light to a key. */
  add(key: number, color: RGB, amount?: number): void;
  /** Lights a key in one colour, over whatever it shows. */
  set(key: number, color: RGB, amount?: number): void;
}

interface Act {
  /** Draws on dark keys. `t` is how long it has been going, in seconds. */
  draw(dt: number, t: number): void;
  press?(key: number): void;
}

const BOTTOM = 5;
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const smooth = (t: number) => t * t * (3 - 2 * t);

/** Smooth noise, 0–1, the same every time. */
function noise(x: number, y: number): number {
  const at = (i: number, j: number) => {
    const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const [i, j] = [Math.floor(x), Math.floor(y)];
  const [u, v] = [smooth(x - i), smooth(y - j)];
  const row = (k: number) => at(i, k) * (1 - u) + at(i + 1, k) * u;
  return row(j) * (1 - v) + row(j + 1) * v;
}

/** A colour from a few, without blending: fewer colours travel faster. */
const pick = (colors: readonly RGB[], t: number): RGB => colors[Math.min(colors.length - 1, Math.floor(clamp(t) * colors.length))];

const HUES: readonly RGB[] = [[255, 20, 40], [255, 110, 0], [255, 220, 0], [40, 255, 60], [0, 220, 255], [70, 90, 255], [210, 40, 255]];

const ACTS: Record<ShowId, (s: Stage) => Act> = {
  fire(s) {
    const colors: RGB[] = [[0, 0, 0], [60, 4, 0], [140, 14, 0], [225, 36, 0], [255, 80, 0], [255, 135, 0], [255, 200, 40]];
    const gusts: { x: number; age: number }[] = [];
    return {
      draw(dt, t) {
        for (const g of gusts) g.age += dt;
        while (gusts.length && gusts[0].age > 1.4) gusts.shift();
        s.spots.forEach(({ x, y }, i) => {
          const up = (BOTTOM - y) / (BOTTOM - s.top);
          const flame = noise(x * 0.62 + Math.sin(t * 0.9) * 0.3, y * 0.75 + t * 3.4) * 0.65 + noise(x * 1.5 + 40, y * 1.3 + t * 5.6) * 0.35;
          const gust = gusts.reduce((sum, g) => sum + Math.max(0, 1 - Math.abs(x - g.x) / 1.8) * (1 - g.age / 1.4), 0);
          s.set(i, pick(colors, flame * 1.05 + 0.42 - up * 0.92 + gust * 0.6));
        });
      },
      press: (key) => void gusts.push({ x: s.spots[key].x, age: 0 }),
    };
  },

  storm(s) {
    const rain = Array.from({ length: 11 }, () => ({ x: s.random() * s.width, y: s.random() * 8 - 2, v: 7 + s.random() * 5 }));
    let bolt: { path: number[]; age: number } | null = null;
    let wait = 1.2;
    const strike = (x: number) => {
      const path: number[] = [];
      for (let y = s.top; y <= BOTTOM; y++) {
        path.push(x);
        x += (s.random() - 0.5) * 2.4;
      }
      bolt = { path, age: 0 };
      // Far enough apart to be easy on the eyes.
      wait = 2.4 + s.random() * 4;
    };
    return {
      draw(dt) {
        wait -= dt;
        if (wait < 0) strike(1 + s.random() * (s.width - 2));
        for (const d of rain) {
          d.y += d.v * dt;
          if (d.y > BOTTOM + 1.5) Object.assign(d, { x: s.random() * s.width, y: s.top - 1 - s.random() * 3 });
        }
        if (bolt && (bolt.age += dt) > 0.9) bolt = null;
        const glow = bolt ? (1 - bolt.age / 0.9) ** 2 : 0;
        s.spots.forEach(({ x, y }, i) => {
          s.set(i, pick([[2, 3, 14], [14, 18, 46], [44, 52, 96], [90, 100, 150]], glow * 0.95));
          if (rain.some((d) => Math.abs(d.x - x) < 0.55 && Math.abs(d.y - y) < 0.6)) s.set(i, [0, 70, 255]);
          if (bolt && glow > 0.12 && Math.abs(bolt.path[Math.round(y) - s.top] - x) < 0.75) s.set(i, glow > 0.5 ? [255, 255, 255] : [150, 150, 255]);
        });
      },
      press: (key) => {
        const { x, y } = s.spots[key];
        strike(x);
        // It comes down through the key.
        const off = x - bolt!.path[Math.round(y) - s.top];
        bolt!.path = bolt!.path.map((p) => p + off);
      },
    };
  },

  reef(s) {
    const colors: RGB[] = [[255, 90, 0], [255, 210, 0], [255, 30, 90], [230, 60, 255]];
    const fish = Array.from({ length: Math.round(s.width / 4) }, (_, i) => ({ x: s.random() * s.width, y: s.top + s.random() * (BOTTOM - s.top), way: i % 2 ? 1 : -1, v: 0.8 + s.random() * 1.1, color: colors[i % colors.length], scared: 0 }));
    const bubbles: Spot[] = [];
    return {
      draw(dt, t) {
        for (const f of fish) {
          f.scared = Math.max(0, f.scared - dt);
          f.x += f.way * f.v * (1 + f.scared * 6) * dt;
          if (f.x < -3 || f.x > s.width + 3) {
            f.way = f.x < 0 ? 1 : -1;
            f.y = s.top + s.random() * (BOTTOM - s.top);
          }
        }
        if (s.random() < dt * 0.6) bubbles.push({ x: s.random() * s.width, y: BOTTOM + 0.5 });
        for (const b of bubbles) b.y -= dt * 2.6;
        while (bubbles.length && bubbles[0].y < s.top - 1) bubbles.shift();
        s.spots.forEach(({ x, y }, i) => {
          const wave = noise(x * 0.35 + t * 0.35, y * 0.5 - t * 0.2) + (BOTTOM - y) * 0.05;
          s.set(i, pick([[0, 6, 40], [0, 16, 70], [0, 34, 100], [0, 62, 130]], wave * 1.25 - 0.2));
          if (bubbles.some((b) => Math.abs(b.x - x) < 0.5 && Math.abs(b.y - y) < 0.5)) s.set(i, [150, 230, 255]);
          for (const f of fish) {
            const along = (f.x - x) * f.way;
            const level = Math.abs(y - (f.y + Math.sin(t * 1.3 + f.v * 9) * 0.5));
            if (level < 0.55 && along > -0.6 && along < 1.5) s.set(i, f.color);
            else if (level < 0.55 && along >= 1.5 && along < 2.2) s.set(i, f.color.map((c) => c * 0.35) as unknown as RGB);
          }
        });
      },
      press: (key) => {
        const { x, y } = s.spots[key];
        bubbles.push({ x, y });
        bubbles.sort((a, b) => a.y - b.y);
        for (const f of fish) {
          if (Math.hypot(f.x - x, f.y - y) > 5) continue;
          f.scared = 1;
          f.way = f.x < x ? -1 : 1;
        }
      },
    };
  },

  fireworks(s) {
    const shells: { x: number; y: number; to: number; age: number; color: RGB; burst: boolean }[] = [];
    let wait = 0.2;
    const launch = (x: number, to: number, from = BOTTOM + 1) => shells.push({ x, y: from, to, age: 0, burst: from <= to, color: HUES[Math.floor(s.random() * HUES.length)] });
    return {
      draw(dt) {
        wait -= dt;
        if (wait < 0) {
          wait = 0.5 + s.random() * 1.1;
          if (shells.length < 4) launch(2 + s.random() * (s.width - 4), s.top + 0.6 + s.random() * 2);
        }
        for (const b of shells) {
          if (b.burst) b.age += dt;
          else if ((b.y -= dt * 7) <= b.to) b.burst = true;
        }
        for (let n = shells.length - 1; n >= 0; n--) if (shells[n].age > 1.5) shells.splice(n, 1);
        s.spots.forEach(({ x, y }, i) => {
          for (const b of shells) {
            if (!b.burst) {
              if (Math.abs(b.x - x) < 0.6 && y > b.y - 0.5 && y < b.y + 1.4) s.add(i, [255, 170, 70], y < b.y + 0.5 ? 1 : 0.25);
              continue;
            }
            const off = Math.hypot(b.x - x, (b.to - y) * 1.15) - Math.sqrt(b.age) * 3.7;
            if (b.age < 0.12 && off < 0.4) s.add(i, [255, 255, 255]);
            else if (off < 0.55 && off > -2.2) s.add(i, b.color, Math.round(clamp((1 - b.age / 1.5) * (off > -0.6 ? 1 : 0.45)) * 5) / 5);
          }
        });
      },
      press: (key) => void launch(s.spots[key].x, s.spots[key].y, s.spots[key].y),
    };
  },

  code(s) {
    const columns = Array.from({ length: Math.ceil(s.width) }, () => ({ y: -s.random() * 9, v: 3.5 + s.random() * 6 }));
    return {
      draw(dt) {
        for (const c of columns) {
          c.y += c.v * dt;
          if (c.y > BOTTOM + 5) Object.assign(c, { y: s.top - 1 - s.random() * 4, v: 3.5 + s.random() * 6 });
        }
        s.spots.forEach(({ x, y }, i) => {
          const back = columns[Math.min(columns.length - 1, Math.floor(x))].y - y;
          if (back < -0.5 || back > 4.5) return;
          s.set(i, back < 0.5 ? [190, 255, 200] : pick([[0, 220, 60], [0, 130, 30], [0, 60, 12], [0, 24, 4]], (back - 0.5) / 4));
        });
      },
      press: (key) => void Object.assign(columns[Math.min(columns.length - 1, Math.floor(s.spots[key].x))], { y: s.spots[key].y, v: 9 }),
    };
  },

  lava(s) {
    const blobs = Array.from({ length: Math.round(s.width / 3.2) }, (_, i) => ({ a: s.random() * 7, b: s.random() * 7, home: ((i + 0.5) / Math.round(s.width / 3.2)) * s.width, size: 1.1 + s.random() * 0.9 }));
    const colors: RGB[] = [[26, 0, 38], [80, 0, 60], [190, 0, 60], [255, 40, 10], [255, 120, 0], [255, 190, 30]];
    let poke: (Spot & { age: number }) | null = null;
    return {
      draw(dt, t) {
        if (poke && (poke.age += dt) > 3) poke = null;
        const at = blobs.map(({ a, b, home, size }) => ({ x: home + Math.sin(t * 0.33 + a) * 2.4, y: (s.top + BOTTOM) / 2 + Math.sin(t * 0.5 + b) * 3.3, size }));
        if (poke) at.push({ ...poke, size: 1.9 * (1 - poke.age / 3) });
        s.spots.forEach(({ x, y }, i) => {
          const heat = at.reduce((sum, b) => sum + b.size ** 2 / ((b.x - x) ** 2 + (b.y - y) ** 2 + 0.7), 0);
          s.set(i, pick(colors, heat * 0.3));
        });
      },
      press: (key) => void (poke = { ...s.spots[key], age: 0 }),
    };
  },

  aurora(s) {
    const colors: RGB[] = [[0, 0, 0], [0, 26, 30], [0, 80, 60], [0, 190, 90], [60, 255, 130], [130, 120, 255], [190, 40, 255]];
    const stars = new Map<number, number>();
    return {
      draw(dt, t) {
        if (s.random() < dt * 1.5) stars.set(Math.floor(s.random() * s.spots.length), 1);
        for (const [key, left] of stars) if (left <= dt) stars.delete(key);
          else stars.set(key, left - dt);
        s.spots.forEach(({ x, y }, i) => {
          const fold = Math.sin(x * 0.42 + t * 0.55 + noise(x * 0.3, t * 0.3) * 4) * 1.3 + Math.sin(x * 0.17 - t * 0.3) * 1.2;
          const above = 3.4 + fold - y;
          // A sharp lower edge, and long rays up from it.
          const ray = 0.65 + 0.35 * noise(x * 1.7 + t * 0.8, 7);
          s.set(i, above < 0 ? pick(colors, 0.3 + above * 0.4) : pick(colors, (0.55 + above * 0.12) * ray));
          const star = stars.get(i);
          if (star && above < -0.4) s.set(i, [220, 230, 255], star > 0.5 ? 1 : 0.4);
        });
      },
      press: (key) => void stars.set(key, 1),
    };
  },

  radar(s) {
    const middle = { x: s.width / 2, y: (s.top + BOTTOM) / 2 };
    const blips: (Spot & { lit: number; v: number })[] = [];
    const place = () => ({ x: s.random() * s.width, y: s.top + s.random() * (BOTTOM - s.top), lit: 0, v: (s.random() - 0.5) * 0.7 });
    for (let i = 0; i < 4; i++) blips.push(place());
    const turnOf = ({ x, y }: Spot) => (Math.atan2((y - middle.y) * 1.6, x - middle.x) / (2 * Math.PI) + 1) % 1;
    return {
      draw(dt, t) {
        const now = (t * 0.32) % 1;
        const behind = (at: Spot) => (now - turnOf(at) + 1) % 1;
        for (const [n, b] of blips.entries()) {
          b.x += b.v * dt;
          b.lit = Math.max(0, b.lit - dt * 0.55);
          if (behind(b) < dt * 0.34 + 0.002) b.lit = 1;
          if (b.x < -1 || b.x > s.width + 1) blips[n] = { ...place(), x: b.x < 0 ? s.width : 0 };
        }
        s.spots.forEach((at, i) => {
          s.set(i, pick([[60, 255, 110], [0, 150, 50], [0, 70, 24], [0, 28, 10], [0, 8, 3], [0, 8, 3], [0, 8, 3]], behind(at) * 1.6));
          for (const b of blips) if (b.lit > 0.05 && Math.hypot(b.x - at.x, b.y - at.y) < 0.75) s.set(i, [255, 60, 20], Math.ceil(b.lit * 4) / 4);
        });
      },
      press: (key) => {
        blips.shift();
        blips.push({ ...s.spots[key], lit: 1, v: (s.random() - 0.5) * 0.7 });
      },
    };
  },

  tennis(s) {
    const rows = [s.top, BOTTOM];
    const middle = (s.top + BOTTOM) / 2;
    const ball = { x: s.width / 2, y: middle, vx: 7, vy: 2.3 };
    const bats = [middle, middle];
    const trail: Spot[] = [];
    let scored = { side: 0, left: 0 };
    let miss = -1;
    const BATS: RGB[] = [[0, 200, 255], [255, 50, 110]];
    const serve = (way: number) => Object.assign(ball, { x: s.width / 2, y: s.top + 1 + s.random() * (BOTTOM - s.top - 2), vx: 7 * way, vy: (s.random() - 0.5) * 5 });
    return {
      draw(dt) {
        if ((scored.left = Math.max(0, scored.left - dt)) === 0) {
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
        }
        if (ball.y < rows[0] || ball.y > rows[1]) {
          ball.vy *= -1;
          ball.y = clamp(ball.y, rows[0], rows[1]);
        }
        bats.forEach((bat, side) => {
          const coming = side ? ball.vx > 0 : ball.vx < 0;
          // Now and then one of them looks the wrong way.
          const want = coming ? (miss === side ? rows[1] + rows[0] - ball.y : ball.y) : middle;
          bats[side] = clamp(bat + clamp(want - bat, -4.2 * dt, 4.2 * dt), rows[0] + 0.6, rows[1] - 0.6);
          const edge = side ? s.width - 1.4 : 1.4;
          if (!coming || (side ? ball.x < edge : ball.x > edge) || ball.x < 0 || ball.x > s.width) return;
          if (Math.abs(ball.y - bats[side]) > 1.25) return;
          ball.vx = -ball.vx * 1.04;
          ball.vy = clamp(ball.vy + (ball.y - bats[side]) * 2 + (s.random() - 0.5) * 2, -6, 6);
          miss = s.random() < 0.18 ? 1 - side : -1;
        });
        if (ball.x < -0.8 || ball.x > s.width + 0.8) {
          scored = { side: ball.x < 0 ? 1 : 0, left: 1.1 };
          miss = -1;
          serve(ball.x < 0 ? 1 : -1);
          trail.length = 0;
        }
        if (!scored.left) trail.unshift({ x: ball.x, y: ball.y });
        trail.length = Math.min(trail.length, 7);
        s.spots.forEach(({ x, y }, i) => {
          if (Math.abs(x - s.width / 2) < 0.5) s.set(i, [10, 14, 22]);
          if (scored.left && (scored.side ? x > s.width / 2 : x < s.width / 2)) s.set(i, BATS[scored.side], Math.ceil((scored.left / 1.1) * 4) / 8);
          if (x < 1.25 && Math.abs(y - bats[0]) < 1.1) s.set(i, BATS[0]);
          if (x > s.width - 1.25 && Math.abs(y - bats[1]) < 1.1) s.set(i, BATS[1]);
          const near = trail.findIndex((b) => Math.abs(b.x - x) < 0.62 && Math.abs(b.y - y) < 0.62);
          if (near >= 0) s.set(i, near < 2 ? [255, 255, 255] : near < 5 ? [70, 76, 90] : [22, 25, 32]);
        });
      },
      // Whoever's side it is reaches for that row.
      press: (key) => {
        const side = s.spots[key].x > s.width / 2 ? 1 : 0;
        bats[side] = s.spots[key].y;
        if (miss === side) miss = -1;
      },
    };
  },

  life(s) {
    const w = Math.ceil(s.width);
    const h = BOTTOM - s.top + 1;
    let ages = new Uint8Array(w * h);
    let wait = 0;
    let dull = 0;
    let before = '';
    const seed = () => (ages = ages.map(() => (s.random() < 0.36 ? 1 : 0)));
    seed();
    const next = () => {
      const was = ages;
      ages = was.map((age, i) => {
        let near = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && was[((Math.floor(i / w) + dy + h) % h) * w + (((i % w) + dx + w) % w)]) near++;
        return near === 3 || (age && near === 2) ? Math.min(9, age + 1) : 0;
      });
      const alive = [...ages].map((a) => Number(a > 0)).join('');
      // Stuck, or going back and forth between two pictures.
      dull = alive === before || ages.every((a, i) => a > 0 === was[i] > 0) || !alive.includes('1') ? dull + 1 : 0;
      before = [...was].map((a) => Number(a > 0)).join('');
      if (dull > 5) seed();
    };
    return {
      draw(dt) {
        if ((wait -= dt) < 0) {
          wait = 0.42;
          next();
        }
        s.spots.forEach(({ x, y }, i) => {
          const age = ages[(Math.round(y) - s.top) * w + Math.min(w - 1, Math.floor(x))];
          if (age) s.set(i, pick([[200, 255, 90], [60, 255, 90], [0, 210, 160], [0, 120, 255], [90, 50, 255]], (age - 1) / 8));
        });
      },
      press: (key) => {
        const [cx, cy] = [Math.floor(s.spots[key].x), Math.round(s.spots[key].y) - s.top];
        for (const [dx, dy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [1, -1]]) ages[((cy + dy + h) % h) * w + ((cx + dx + w) % w)] = 1;
        dull = 0;
      },
    };
  },

  clock(s) {
    const { byCode, keys } = s.layout;
    const at = (codes: readonly string[]) => codes.map((c) => keys.indexOf(byCode.get(c)!));
    const digits = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0'];
    const letters = [...'QWERTYUIOP'].map((c) => `Key${c}`);
    const small = !byCode.has('F1');
    // Hours along the F keys, minutes on the two rows below: tens, then ones. Without F keys, all one row down.
    const hours = at(small ? [...digits, 'Minus', 'Equal'] : Array.from({ length: 12 }, (_, i) => `F${i + 1}`));
    const [tens, ones] = small ? [at(letters), at([...'ASDFGHJKL'].map((c) => `Key${c}`).concat('Semicolon'))] : [at(digits), at(letters)];
    const seconds = at([...'ZXCVBNM'].map((c) => `Key${c}`).concat('Comma', 'Period', 'Slash'));
    return {
      draw() {
        const now = s.now();
        const hour = (now.getHours() + 11) % 12;
        const minute = now.getMinutes();
        const beat = (now.getSeconds() + now.getMilliseconds() / 1000) / 6;
        hours.forEach((key, i) => i <= hour && s.set(key, [255, 90, 0], i === hour ? 1 : 0.18));
        tens.forEach((key, i) => i < Math.floor(minute / 10) && s.set(key, [0, 170, 255]));
        ones.forEach((key, i) => i < minute % 10 && s.set(key, [150, 60, 255]));
        seconds.forEach((key, i) => s.set(key, [255, 255, 255], Math.ceil(clamp(beat - i) * 6) / 24));
      },
    };
  },

  message(s) {
    let at = 0;
    return {
      draw(dt) {
        const said = s.text().trim().toUpperCase() || 'HELLO';
        const columns = [...said].flatMap((c, n) => {
          const rows = GLYPHS[c] ?? GLYPHS['?'];
          return [...Array.from({ length: rows[0].length }, (_, x) => ({ on: rows.map((r) => r[x] === '#'), n })), { on: [], n }];
        });
        const length = columns.length + Math.ceil(s.width) + 1;
        at = (at + dt * 4.6) % length;
        s.spots.forEach(({ x, y }, i) => {
          const column = columns[Math.floor(x + at - s.width)];
          if (column?.on[y - s.top]) s.set(i, HUES[column.n % HUES.length]);
        });
      },
    };
  },
};

/** Letters five rows tall. Wider ones where three columns can't tell them apart. */
const GLYPHS: Record<string, readonly string[]> = Object.fromEntries(
  Object.entries({
    A: '.#. #.# ### #.# #.#', B: '##. #.# ##. #.# ##.', C: '.## #.. #.. #.. .##', D: '##. #.# #.# #.# ##.', E: '### #.. ##. #.. ###', F: '### #.. ##. #.. #..',
    G: '.## #.. #.# #.# .##', H: '#.# #.# ### #.# #.#', I: '### .#. .#. .#. ###', J: '..# ..# ..# #.# .#.', K: '#.# #.# ##. #.# #.#', L: '#.. #.. #.. #.. ###',
    M: '#...# ##.## #.#.# #...# #...#', N: '#..# ##.# #.## #..# #..#', O: '.#. #.# #.# #.# .#.', P: '##. #.# ##. #.. #..', Q: '.##. #..# #..# #.## .###', R: '##. #.# ##. #.# #.#',
    S: '.## #.. .#. ..# ##.', T: '### .#. .#. .#. .#.', U: '#.# #.# #.# #.# ###', V: '#.# #.# #.# #.# .#.', W: '#...# #...# #.#.# ##.## #...#', X: '#.# #.# .#. #.# #.#',
    Y: '#.# #.# .#. .#. .#.', Z: '### ..# .#. #.. ###', 0: '### #.# #.# #.# ###', 1: '.#. ##. .#. .#. ###', 2: '##. ..# .#. #.. ###', 3: '##. ..# .#. ..# ##.',
    4: '#.# #.# ### ..# ..#', 5: '### #.. ##. ..# ##.', 6: '.## #.. ### #.# ###', 7: '### ..# .#. .#. .#.', 8: '### #.# ### #.# ###', 9: '### #.# ### ..# ##.',
    ' ': '.. .. .. .. ..', '.': '. . . . #', ',': '.. .. .. .# #.', '!': '# # # . #', '?': '##. ..# .#. ... .#.', "'": '# # . . .', '-': '... ... ### ... ...',
    '+': '... .#. ### .#. ...', ':': '. # . # .', '/': '..# ..# .#. #.. #..', '&': '.#.. #.#. .#.# #.#. .#.#', '#': '.#.#. ##### .#.#. ##### .#.#.', '♥': '.#.#. ##### ##### .###. ..#..',
  }).map(([c, rows]) => [c, rows.split(' ')]),
);

/** How much faster than drawn, by speed. */
const PACE = [0.4, 0.7, 1, 1.5, 2.2];
/** Shorter than this isn't worth a new picture. */
const FRAME = 1 / 30;

export class ShowSim implements Playing {
  readonly out: Float32Array;
  version = 0;
  private readonly act: Act;
  private t = 0;
  private due = FRAME;

  constructor(
    private readonly layout: Layout,
    readonly id: ShowId,
    /** Looked at for every picture, so changes show at once. */
    private readonly settings: () => ShowSettings,
    seed = 1,
    now = () => new Date(),
  ) {
    const { keys, width } = layout;
    const out = (this.out = new Float32Array(keys.length * 3));
    let state = (seed * 48271) % 0x7fffffff || 1;
    this.act = ACTS[id]({
      spots: keys.map((k) => ({ x: k.x + k.w / 2, y: k.row + (k.h - 1) / 2 })),
      width,
      top: Math.min(...keys.map((k) => k.row)),
      layout,
      random: () => (state = (state * 48271) % 0x7fffffff) / 0x7fffffff,
      now,
      text: () => settings().text,
      add: (key, color, amount = 1) => color.forEach((c, n) => (out[key * 3 + n] = Math.min(1, out[key * 3 + n] + (c / 255) * amount))),
      set: (key, color, amount = 1) => color.forEach((c, n) => (out[key * 3 + n] = (c / 255) * amount)),
    });
  }

  step(dt: number): void {
    this.due += Math.min(dt, 0.25);
    if (this.due < FRAME) return;
    const { brightness, speed } = this.settings();
    const by = this.due * PACE[clamp(speed, 0, 4)];
    this.due = 0;
    this.t += by;
    this.out.fill(0);
    this.act.draw(by, this.t);
    const level = [0.2, 0.4, 0.6, 0.8, 1][clamp(brightness, 0, 4)];
    if (level < 1) for (let i = 0; i < this.out.length; i++) this.out[i] *= level;
    this.version++;
  }

  press(index: number): void {
    const key = this.layout.keys.findIndex((k) => k.index === index);
    if (key >= 0) this.act.press?.(key);
  }
}

// ── Getting it across ───────────────────────────────────────────────────────

/** Packets a picture may take over the air. At 12 ms each, this many is about eight pictures a second. */
const PACKETS = 9;
const PACKET = 14;
/** Four bytes for a colour, one for each key in it. */
const COLOR = 4;

/**
 * A picture as the keyboard can take it in good time: colours close to each
 * other become one until it fits. `shown` gets what is left, as the keyboard
 * will show it.
 */
export function squeeze(out: Float32Array, { keys }: Layout, shown: Float32Array, room = PACKETS * PACKET): Map<number, RGB> {
  interface Group {
    color: number[];
    keys: number[];
  }
  const found = new Map<string, Group>();
  let lit = 0;
  for (let i = 0; i < keys.length; i++) {
    const color = [0, 1, 2].map((c) => Math.round(out[i * 3 + c] * 255));
    if (Math.max(...color) < 3) continue;
    lit++;
    const same = found.get(String(color));
    if (same) same.keys.push(i);
    else found.set(String(color), { color, keys: [i] });
  }
  const groups = [...found.values()];
  const most = Math.max(4, Math.floor((room - lit) / COLOR));
  while (groups.length > most) {
    let best = Infinity;
    let pair = [0, 1];
    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        const [p, q] = [groups[a], groups[b]];
        // Dark colours differ more to the eye than their numbers say, and few keys are worth less.
        const off = p.color.reduce((sum, v, n) => sum + (Math.sqrt(v) - Math.sqrt(q.color[n])) ** 2, 0) * Math.min(p.keys.length, q.keys.length);
        if (off < best) [best, pair] = [off, [a, b]];
      }
    }
    const [a, b] = pair.map((i) => groups[i]);
    const n = a.keys.length + b.keys.length;
    a.color = a.color.map((v, c) => Math.round((v * a.keys.length + b.color[c] * b.keys.length) / n));
    a.keys.push(...b.keys);
    groups.splice(pair[1], 1);
  }
  shown.fill(0);
  const picture = new Map<number, RGB>();
  for (const g of groups) {
    for (const i of g.keys) {
      picture.set(keys[i].index, g.color as unknown as RGB);
      for (let c = 0; c < 3; c++) shown[i * 3 + c] = g.color[c] / 255;
    }
  }
  return picture;
}
