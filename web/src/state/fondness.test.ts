import { expect, test } from 'bun:test';
import { STRANGER, askedNow, cameBy, mayAsk, thanked } from './fondness';

const day = (n: number) => new Date(2026, 0, n, 12);

test('asks after three different days and three saves, not before', () => {
  let f = cameBy(cameBy(STRANGER, day(1)), day(1));
  expect(f.days).toBe(1);
  f = { ...cameBy(f, day(2)), saves: 9 };
  expect(mayAsk(f)).toBe(false);
  f = cameBy(f, day(9));
  expect(mayAsk({ ...f, saves: 2 })).toBe(false);
  expect(mayAsk(f)).toBe(true);
});

test('asks once more a month after "not now", and then never again', () => {
  const f = { ...STRANGER, days: 5, saves: 5 };
  const once = askedNow(f, +day(1));
  expect(mayAsk(once, +day(20))).toBe(false);
  expect(mayAsk(once, +day(40))).toBe(true);
  expect(mayAsk(askedNow(once, +day(40)), +day(400))).toBe(false);
  expect(mayAsk(thanked(once), +day(400))).toBe(false);
});
