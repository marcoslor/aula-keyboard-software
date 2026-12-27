/** What everything made of cells moves to: one clock, where the pointer is, and the rings that clicks leave. */

export const pointer = { x: 0, y: 0, over: false, down: false };

export interface Ring {
  x: number;
  y: number;
  /** When it started, as in `performance.now()`. */
  at: number;
  force: number;
}
/** As many as the shader has room for. */
export const RINGS = 5;
export const RING_MS = 1500;
export const rings: Ring[] = [];

/** Slow drifting needs no more, and it looks right on cells this size. */
const IDLE_MS = 66;
/** It keeps up with the screen for this long after anything happened. */
const LIVELY_MS = 900;

const all = new Set<(now: number, dt: number) => void>();
let [frame, last, until] = [0, 0, 0];

export const stir = () => void (until = performance.now() + LIVELY_MS);

export function ring(x: number, y: number, force = 1): void {
  rings.push({ x, y, at: performance.now(), force });
  if (rings.length > RINGS) rings.shift();
  until = performance.now() + RING_MS;
}

function tick(now: number) {
  frame = requestAnimationFrame(tick);
  if (now > until && now - last < IDLE_MS) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  while (rings.length && now - rings[0].at > RING_MS) rings.shift();
  for (const draw of all) draw(now, dt);
}

const move = (e: PointerEvent) => {
  Object.assign(pointer, { x: e.clientX, y: e.clientY, over: e.pointerType === 'mouse' || e.buttons > 0 });
  stir();
};
const press = (e: PointerEvent) => {
  move(e);
  pointer.down = true;
  ring(e.clientX, e.clientY);
};
const release = (e: PointerEvent) => {
  pointer.down = false;
  if (e.pointerType !== 'mouse') pointer.over = false;
  stir();
};
const leave = () => {
  pointer.over = false;
  stir();
};
const EVENTS = [
  ['pointermove', move],
  ['pointerdown', press],
  ['pointerup', release],
  ['pointercancel', release],
] as const;

/** Called for every picture. The browser stops it by itself when the page is out of sight. */
export function onFrame(draw: (now: number, dt: number) => void): () => void {
  if (!all.size) {
    // Before anything gets to stop them.
    for (const [name, fn] of EVENTS) window.addEventListener(name, fn, true);
    document.documentElement.addEventListener('pointerleave', leave);
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }
  all.add(draw);
  return () => {
    all.delete(draw);
    if (all.size) return;
    cancelAnimationFrame(frame);
    for (const [name, fn] of EVENTS) window.removeEventListener(name, fn, true);
    document.documentElement.removeEventListener('pointerleave', leave);
  };
}

/** Goes most of the way there in `seconds`, however often it's called. */
export const ease = (from: number, to: number, dt: number, seconds: number) => to + (from - to) * Math.exp((-3 * dt) / seconds);
