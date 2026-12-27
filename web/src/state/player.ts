/** Plays animations on the keyboard: from here, one picture after the other. */

import type { Keyboard } from '@/lib/hid/keyboard';
import type { Layout } from '@/lib/layout';
import { squeeze, type Playing, type ShowSim } from '@/lib/shows';

/**
 * Keeps time in a tab nobody is looking at. The page's own timers slow down to
 * one tick a second there. Those of a worker don't, but on a Mac each still takes
 * about 100 ms, however short, so a picture should take few of them. Only a page
 * with something in view gets short ones, which is what the small window is for.
 */
const clock = (() => {
  let worker: Worker | null = null;
  let last = 0;
  const due = new Map<number, () => void>();
  return (ms: number): Promise<void> =>
    new Promise((resolve) => {
      if (!worker) {
        const code = 'onmessage = ({ data: [id, ms] }) => setTimeout(() => postMessage(id), ms)';
        worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
        worker.onmessage = ({ data }: MessageEvent<number>) => {
          due.get(data)?.();
          due.delete(data);
        };
      }
      due.set(++last, resolve);
      worker.postMessage([last, ms]);
    });
})();

/** Milliseconds between pictures, at best. */
const FRAME = 33;
/** Left free after each picture, for everything else the keyboard has to say over the air. */
const REST = 28;
/** The keyboard goes back to its own lighting after two seconds, so a picture that stays is sent again before that. */
const REMIND = 1000;

/** Starts it. `port` is the keyboard to show it on, if there is one right now. Stopping leaves the keys dark, unless there's a `next` one. */
export function play(sim: ShowSim, layout: Layout, port: () => Keyboard | null): { show: Playing; stop(next?: boolean): void } {
  const out = new Float32Array(sim.out.length);
  let version = 0;
  let playing = true;
  let dark = true;
  // On the page it moves with the keyboard, picture by picture.
  const show: Playing = {
    out,
    get version() {
      return version;
    },
    step() {},
    press: (index) => sim.press(index),
  };

  const run = async () => {
    let then = performance.now();
    let sent = '';
    let sentAt = 0;
    while (playing) {
      const now = performance.now();
      let rest = 1;
      sim.step((now - then) / 1000);
      then = now;
      const keyboard = port();
      const picture = keyboard && squeeze(sim.out, layout, out, keyboard.transport.kind === 'wired' ? Infinity : undefined);
      if (!picture) out.set(sim.out);
      version++;
      if (picture) {
        const next = JSON.stringify([...picture]);
        if (next !== sent || now - sentAt > REMIND) {
          [sent, sentAt] = [next, now];
          // It may just have been unplugged. If not, the next picture gets there.
          await keyboard.show(picture, clock).catch(() => {});
          rest = REST;
        }
      }
      const unseen = !keyboard && document.hidden;
      await clock(unseen ? 500 : Math.max(rest, FRAME - (performance.now() - now)));
    }
    // Dark until its own lighting comes back, rather than stuck.
    if (dark) await port()?.show(new Map(), clock).catch(() => {});
  };
  void run();
  return {
    show,
    stop: (next = false) => {
      playing = false;
      dark = !next;
    },
  };
}
