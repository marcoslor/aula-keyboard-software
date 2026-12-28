/**
 * The app in a real Chrome, saving to AULA's own firmware in an emulator.
 *
 *   bun run dev                # in one terminal
 *   bun run test:browser       # in another, or with the address of a site
 */

import { chromium } from 'playwright';
import { CMD } from '@/lib/hid/protocol';
import { MODELS } from '@/lib/models';
import { FirmwareKeyboard } from './firmware/keyboard';

const site = process.argv[2] ?? 'http://localhost:3000';
const F87 = MODELS.f87;
const steps: string[] = [];
/** Waits for something to be so, as a busy computer can take a while. */
async function until(so: () => boolean | Promise<boolean>, ms = 10_000): Promise<boolean> {
  for (const end = Date.now() + ms; Date.now() < end; await Bun.sleep(100)) if (await so()) return true;
  return false;
}
const check = (what: string, ok: boolean) => {
  steps.push(`${ok ? 'ok  ' : 'FAIL'} ${what}`);
  console.log(steps.at(-1));
  if (!ok) process.exitCode = 1;
};

let keyboard = new FirmwareKeyboard(new Uint8Array(await Bun.file(new URL('firmware/f87.bin', import.meta.url)).arrayBuffer()));
const browser = await chromium.launch({ channel: 'chrome' });
/** Milliseconds each packet takes. */
let pace = 0;
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.setDefaultTimeout(15_000);
page.on('pageerror', (e) => check(`no errors on the page: ${e.message}`, false));
await page.exposeFunction('exchange', async (report: number[]) => {
  if (pace) await Bun.sleep(pace);
  const said = keyboard.exchange(Uint8Array.from(report)).map((p) => [...p]);
  // Its clock only runs when told to, and pictures are drawn as time passes.
  if (report[1] === CMD.show) keyboard.pass(12);
  return said;
});
await page.addInitScript(() => {
  const heard = new Set<(e: unknown) => void>();
  const say = (window as unknown as { exchange(r: number[]): Promise<number[][]> }).exchange;
  const dongle = {
    vendorId: 0x3554,
    productId: 0xfa09,
    productName: '2.4G Wireless Receiver',
    opened: false,
    collections: [{ usagePage: 0xff02, usage: 2 }],
    async open() {
      this.opened = true;
    },
    async close() {
      this.opened = false;
    },
    addEventListener: (_: string, fn: (e: unknown) => void) => heard.add(fn),
    removeEventListener: (_: string, fn: (e: unknown) => void) => heard.delete(fn),
    async sendReport(id: number, data: Uint8Array) {
      for (const packet of await say([id, ...new Uint8Array(data)])) {
        heard.forEach((fn) => fn({ reportId: packet[0], data: new DataView(Uint8Array.from(packet.slice(1)).buffer) }));
      }
    },
  };
  const hid = Object.assign(new EventTarget(), {
    requestDevice: async () => (sessionStorage.setItem('allowed', '1'), [dongle]),
    getDevices: async () => (sessionStorage.getItem('allowed') ? [dongle] : []),
  });
  Object.defineProperty(navigator, 'hid', { value: hid });
});

const tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
const save = async () => {
  await page.keyboard.press('ControlOrMeta+KeyS');
  await page.waitForFunction(() => /saved/i.test(document.body.innerText) || !document.querySelector('.save-button'), null, { timeout: 30_000 });
  await page.waitForTimeout(1500);
};

await page.goto(site);
await page.getByRole('button', { name: 'Connect keyboard', exact: true }).click();
const mine = page.locator('.keyboard-button[aria-haspopup=dialog]');
await page.locator('.connect').waitFor({ state: 'detached' });
check('connecting picks the right keyboard by itself', /^F87(,|$)/.test((await mine.innerText()).trim()));

// Choosing a colour. The keyboard has said which one it is, so there's nothing else to choose.
await mine.click();
await page.getByRole('button', { name: 'Cool Black', exact: true }).click();
await page.keyboard.press('Escape');
const colour = async () => (await mine.getAttribute('title'))?.split('.')[0];
const cancelled = await colour();
await mine.click();
await page.keyboard.press('ArrowRight');
await page.getByRole('button', { name: 'Done', exact: true }).click();
check(`its colour can be chosen, or left as it was: ${cancelled}, ${await colour()}`, cancelled === 'Salt White Blue' && (await colour()) === 'Cool Black');

await page.getByRole('button', { name: 'Ripples', exact: true }).click();
await save();
check('an effect runs on the keyboard after Save', await until(() => keyboard.effect === 7));

await tab('Keys');
await page.locator(`#key-${F87.byCode.get('CapsLock')!.index}`).focus();
await page.keyboard.press('Enter');
await page.getByRole('button', { name: 'Press a key to assign' }).click();
await page.keyboard.press('KeyT');
await save();

await tab('Light');
await page.getByRole('button', { name: 'Waterfall', exact: true }).click();
pace = 45;
await page.keyboard.press('ControlOrMeta+KeyS');
await page.waitForTimeout(900);
const locked = () => page.locator('.frame').evaluate((e) => (e as HTMLElement).inert);
check('nothing can be changed while it saves', await locked());
if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT.replace('.png', '-saving.png') });
await page.locator('.save-bar[data-kind=done]').waitFor();
if (process.env.SHOT) await page.waitForTimeout(150).then(() => page.screenshot({ path: process.env.SHOT!.replace('.png', '-saved.png') }));
check('and after that everything is back', !(await locked()) && keyboard.effect === 16);
pace = 0;

const flash = keyboard.flash.slice();
await page.locator('.kinds').getByRole('button', { name: 'Live' }).click();
await page.getByRole('button', { name: 'Reef', exact: true }).click();
let blue = 0;
await until(() => {
  keyboard.pass(1);
  blue = [...keyboard.lit.values()].filter(([r, , b]) => b > r).length;
  return keyboard.lit.size > 80 && blue > 40;
});
check(`a live animation is on the keys: ${blue} of them are blue`, keyboard.lit.size > 80 && blue > 40);
const mini = page.context().waitForEvent('page');
await page.getByRole('button', { name: 'Pop out', exact: true }).click();
check('the small window shows it too', await (await mini).locator('canvas').isVisible());
// This browser never says that a page is hidden, so this does.
const hide = (hidden: boolean) =>
  page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', { value: hidden, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
const pixels = () => page.locator('canvas.board').evaluate((e) => (e as HTMLCanvasElement).width);
const before = await pixels();
await hide(true);
// One pixel, or none when it draws fewer of them for a slow computer.
await until(async () => (await pixels()) < 2, 25_000);
const away = await pixels();
await hide(false);
await until(async () => (await pixels()) > 300);
const again = await pixels();
check(`out of sight, the board gives its memory back, and takes it again: ${before}, ${away}, ${again} wide`, away < 2 && again > 300);
await page.getByRole('button', { name: 'Stop', exact: true }).click();
check('stopping closes the small window', (await mini).isClosed() || (await (await mini).waitForEvent('close').then(() => true)));
check('stopping it clears them', await until(() => (keyboard.pass(1), keyboard.lit.size === 0), 2000));
keyboard.pass(2500);
check('and its own lighting comes back, with nothing stored', keyboard.lit.size > 80 && keyboard.effect === 16 && keyboard.flash.every((b, i) => b === flash[i]));
await page.locator('.kinds').getByRole('button', { name: 'Effects' }).click();
await page.getByRole('button', { name: 'Ripples', exact: true }).click();
await save();

keyboard = keyboard.restart();
await page.reload();
await page.locator('.connect').waitFor({ state: 'detached' });
check('it reconnects after a reload', await until(async () => /^F87(,|$)/.test((await mine.innerText()).trim())));
await tab('Keys');
let caps = '';
await until(async () => /: T$/.test((caps = await page.locator(`#key-${F87.byCode.get('CapsLock')!.index}`).innerText())));
check(`a remapped key survives switching both off: ${caps}`, /: T$/.test(caps));
await tab('Light');
check('and so does the effect', await until(async () => (await page.getByRole('button', { name: 'Ripples', exact: true }).getAttribute('aria-pressed')) === 'true'));
await page.screenshot({ path: process.env.SHOT });

await Promise.race([browser.close(), Bun.sleep(3000)]);
process.exit();
