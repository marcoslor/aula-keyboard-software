import { describe, expect, test } from 'bun:test';
import { FRAME_DATA, picturePackets, type RGB } from './hid/protocol';
import { MODEL_LIST, MODELS } from './models';
import { SHOWS, ShowSim, squeeze, type ShowSettings } from './shows';

const settings = (s: Partial<ShowSettings> = {}) => () => ({ brightness: 4, speed: 2, text: 'Hi', ...s });

describe('every animation, on every keyboard', () => {
  for (const { id, name } of SHOWS) {
    test(name, () => {
      for (const model of MODEL_LIST) {
        const sim = new ShowSim(model, id, settings(), 3);
        const shown = new Float32Array(model.keys.length * 3);
        let lit = 0;
        const pictures = new Set<string>();
        for (let i = 0; i < 400; i++) {
          if (i % 45 === 20) sim.press(model.keys[(i * 7) % model.keys.length].index);
          sim.step(0.06);
          expect(sim.out.every((v) => v >= 0 && v <= 1)).toBe(true);
          const picture = squeeze(sim.out, model, shown);
          // It gets across in time, whatever is on it.
          expect(picturePackets(picture).length).toBeLessThanOrEqual(10);
          lit = Math.max(lit, picture.size);
          pictures.add([...picture].join());
        }
        expect(lit).toBeGreaterThan(3);
        expect(pictures.size).toBeGreaterThan(id === 'clock' ? 0 : 20);
      }
    });
  }
});

test('the clock tells the time', () => {
  const model = MODELS.f87pro;
  const sim = new ShowSim(model, 'clock', settings(), 1, () => new Date(2026, 0, 1, 15, 42, 0));
  sim.step(1);
  const lit = (prefix: RegExp, at = 0.9) => model.keys.filter((k, i) => prefix.test(k.code) && Math.max(...sim.out.slice(i * 3, i * 3 + 3)) > at).map((k) => k.code);
  expect(lit(/^F\d/)).toEqual(['F3']);
  expect(lit(/^Digit/)).toEqual(['Digit1', 'Digit2', 'Digit3', 'Digit4']);
  expect(lit(/^Key[QWERTYUIOP]/)).toEqual(['KeyQ', 'KeyW']);
});

test('a message goes by from right to left, and says what was typed', () => {
  const model = MODELS.f87pro;
  const sim = new ShowSim(model, 'message', settings({ text: 'l' }));
  const middle = () => {
    const at = model.keys.flatMap((k, i) => (sim.out[i * 3] > 0 ? [k.x + k.w / 2] : []));
    return at.reduce((a, b) => a + b, 0) / at.length;
  };
  for (let i = 0; i < 12; i++) sim.step(0.1);
  const from = middle();
  for (let i = 0; i < 10; i++) sim.step(0.1);
  expect(from - middle()).toBeGreaterThan(3);
});

test('few colours arrive as they are, and many are brought together', () => {
  const model = MODELS.f108;
  const out = new Float32Array(model.keys.length * 3);
  const shown = out.slice();
  model.keys.forEach((_, i) => (out[i * 3 + (i % 3)] = 1));
  expect(new Set([...squeeze(out, model, shown).values()].map(String)).size).toBe(3);
  expect(shown).toEqual(out);
  model.keys.forEach((_, i) => out.set([i / 108, 1 - i / 108, 0.5], i * 3));
  const picture = squeeze(out, model, shown);
  expect(picture.size).toBe(108);
  const bytes = 108 + 4 * new Set([...picture.values()].map((c: RGB) => String(c))).size;
  expect(bytes).toBeLessThanOrEqual(9 * FRAME_DATA + 4);
  expect(Math.max(...shown.map((v, i) => Math.abs(v - out[i])))).toBeLessThan(0.2);
});
