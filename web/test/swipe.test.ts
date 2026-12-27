import { describe, expect, test } from 'bun:test';
import { Swipes } from '@/poc/lab/swipe';

/** Fingers speed up and let go, and then it coasts: a picture every 16 ms, as macOS sends them. */
const swipe = (top: number, way = 1, coast = 70): number[] => [...[0.15, 0.4, 0.75, 1, 1, 0.95].map((v) => v * top), ...Array.from({ length: coast }, (_, i) => top * 0.92 * Math.exp(-i / 14))].map((v) => way * Math.max(1, Math.round(v)));

function steps(...parts: (number[] | { wait: number })[]): number[] {
  const s = new Swipes();
  let now = 1000;
  const out: number[] = [];
  for (const p of parts) {
    if ('wait' in p) now += p.wait;
    else for (const by of p) {
      now += 16;
      const { step } = s.feed(by, now);
      if (step) out.push(step);
    }
  }
  return out;
}

describe('one swipe on a trackpad is one step', () => {
  for (const top of [6, 12, 30, 60, 140, 300]) test(`at ${top} pixels a picture`, () => expect(steps(swipe(top))).toEqual([1]));
  test('and both ways', () => expect(steps(swipe(40), { wait: 400 }, swipe(40, -1))).toEqual([1, -1]));
  test('turning back counts while it still coasts', () => expect(steps(swipe(80, 1, 8), swipe(30, -1))).toEqual([1, -1]));
  test('so does another one the same way', () => expect(steps(swipe(80, 1, 22), swipe(70))).toEqual([1, 1]));
  test('and a gentle one after a hard one', () => expect(steps(swipe(200, 1, 45), swipe(30))).toEqual([1, 1]));
  test('a slow, uneven drag is one', () => expect(steps([3, 5, 9, 14, 11, 15, 18, 13, 17, 14, 16, 12, 9, 6, 3, 2, 1])).toEqual([1]));
  test('a brush of a finger is none', () => expect(steps([1, 2, 3, 2, 1, 1])).toEqual([]));
});

test('it can be followed on its way, and started over', () => {
  const s = new Swipes();
  expect(s.feed(15, 10).at).toBeCloseTo(0.25);
  expect(s.feed(15, 26).at).toBeCloseTo(0.5);
  expect(s.feed(-6, 42).at).toBeCloseTo(-0.1);
});

test('each click of a mouse wheel is a step, however small macOS makes it', () => {
  const s = new Swipes();
  expect([4, 4, -4, 120].map((by, i) => s.feed(by, 1000 + i * 300, true).step)).toEqual([1, 1, -1, 1]);
});
