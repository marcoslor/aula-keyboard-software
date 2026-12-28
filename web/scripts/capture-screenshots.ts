#!/usr/bin/env bun
/**
 * Takes the README's screenshots. Needs Chrome and the app on port 3000
 * (`bun run build && bun run start`).
 *
 *   bun run capture [url]
 */

import { mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';

const URL = process.argv[2] ?? 'http://localhost:3000';
const OUT = resolve(import.meta.dir, '../../docs/screenshots');

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
/** A page that remembers nothing of the ones before it. */
const open = async (path: string) => {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  page.setDefaultTimeout(10_000);
  await page.goto(new globalThis.URL(path, URL).href);
  return page;
};
let page = await open('/');

const button = (name: string) => page.getByRole('button', { name, exact: true }).first().click();
const section = (name: string) => page.locator('.sections').getByRole('button', { name, exact: true }).click();
/** One of the names at the left, which say how things are in small print. */
const place = (name: string) => page.locator('.lamps button').filter({ hasText: new RegExp(`^${name}`) }).first().click();
const shoot = async (name: string) => {
  // Off everything, or whatever is pointed at plays on the board.
  await page.mouse.move(720, 4);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: join(OUT, `${name}.png`) });
};

await button('Blossom');
await shoot('light');

await page.locator('.kinds').getByRole('button', { name: 'Painted' }).click();
await button('Vapor');
await shoot('paint');

await page.close();
page = await open('/?keyboard=f108');
await page.locator('.kinds').getByRole('button', { name: 'Live' }).click();
await button('Message');
await page.waitForTimeout(3300);
await shoot('live');

await page.close();
page = await open('/');
await place('Scenes');
await button('Neon city');
await shoot('scenes');

await section('Keys');
await place('Fn');
await shoot('keys');

await section('Macros');
await button('Make one');
await page.getByPlaceholder('Text to type out').fill('Hello');
await page.keyboard.press('Enter');
await shoot('macros');

// The keyboards' own pages show these too, as webp: cwebp -q 82 f75.png -o ../../web/public/f75.webp
for (const id of ['f75', 'f99', 'f108', 'f65']) {
  await page.close();
  page = await open(`/?keyboard=${id}`);
  await button('Stream');
  await shoot(id);
}
await page.close();
page = await open('/?keyboard=f75');
await page.locator('.keyboard-button[aria-haspopup=dialog]').click();
await shoot('picker');

// What links to the site show: the keyboard in the dark, under its name.
await page.close();
page = await open('/');
await page.setViewportSize({ width: 1200, height: 630 });
await button('Blossom');
await page.locator('.keyboard-button[aria-haspopup=dialog]').click();
await button('Turn the room lights off');
await page.addStyleTag({
  content: `
    .picker > * { display: none !important; }
    .layout[data-picking] .slot { inset: 225px 36px -20px !important; }
    .title { position: absolute; inset: 40px 0 auto; text-align: center; line-height: 1.1; }
    .title b { display: block; font-size: 82px; font-weight: 900; font-stretch: 116%; letter-spacing: -0.02em; }
    .title span { display: block; margin-top: 14px; font-size: 34px; font-weight: 600; }`,
});
await page.locator('main').evaluate((main) => {
  const title = document.createElement('div');
  title.className = 'title';
  title.innerHTML = '<b>AULA Keyboard Software</b><span>RGB, keys and macros, in your browser</span>';
  main.append(title);
});
await page.waitForTimeout(2500);
await page.screenshot({ path: resolve(import.meta.dir, '../src/app/opengraph-image.png') });

await page.close();
page = await open('/ascii');
await page.waitForTimeout(800);
await page.keyboard.type('caps = esc');
await page.keyboard.press('Enter');
await page.keyboard.type('fn+j = ');
await shoot('ascii');

await browser.close();
