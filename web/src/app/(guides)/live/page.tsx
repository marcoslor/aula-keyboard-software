import Link from 'next/link';
import { SHOWS } from '@/lib/shows';
import { guide } from '../guide';

export const metadata = guide(
  '/live',
  'Live RGB Animations on AULA Keyboards: How They Work',
  'Play fire, fireworks, a clock or a scrolling message on an AULA keyboard from your browser. Why the tab has to stay open, and how to keep it smooth in the background.',
);

const names = new Intl.ListFormat('en-GB').format(SHOWS.map((s) => s.name));

export default function Page() {
  return (
    <>
      <h1>Live animations on an AULA keyboard</h1>
      <p>
        These are animations the keyboard doesn’t have: {names}. <Link href="/">Open the app</Link>, connect your keyboard, then choose Light and Live.
      </p>

      <h2>Keep the tab open</h2>
      <p>
        The keyboard can’t store these. The page draws each picture and sends it, a few every second. When you close the tab, the keyboard goes back to its own
        lighting about two seconds later. Nothing you saved has changed.
      </p>

      <h2>Why does it slow down in the background?</h2>
      <p>
        Browsers save power by slowing down pages you can’t see. That goes for a tab behind another tab, a minimised window, and a window covered by others. In
        Chrome on a Mac, we measured about one picture a second instead of six. No website can turn that off.
      </p>

      <h2>Keep it smooth</h2>
      <ul>
        <li>
          <strong>Press Pop out.</strong> A small window with the animation stays on top, and the browser runs the page at full speed while it’s open. Keep the tab
          open too.
        </li>
        <li>Or give the app its own window, and leave a part of it in view.</li>
      </ul>

      <h2>It stopped by itself</h2>
      <ul>
        <li>
          <strong>The keyboard went to sleep.</strong> Animations don’t count as typing. Press a key, or set a longer sleep timer in the app, under Board.
        </li>
        <li>
          <strong>The browser closed the tab to free memory.</strong> Chrome’s Memory Saver can do that. Pin the tab, or add the site under Settings, Performance,
          Always keep these sites active.
        </li>
        <li>
          <strong>The computer went to sleep.</strong> It has to be awake to send the pictures.
        </li>
      </ul>

      <h2>What works with it</h2>
      <p>
        Chrome and Edge on a computer. The keyboard’s side lights and badge strip keep their own effect. The lights stay on while it plays, so the{' '}
        <Link href="/battery">battery</Link> drains faster than with them off.
      </p>
    </>
  );
}
