import Link from 'next/link';
import { KeyboardGuide } from '../KeyboardGuide';
import { guide } from '../guide';

export const metadata = guide(
  '/f65',
  'AULA F65 and F65 Pro Software for Mac, Windows and Linux, No Download',
  'Change the RGB lighting, keys and macros of an AULA F65 or F65 Pro from your browser, with no driver to install. Plus every AULA F65 Fn shortcut.',
);

export default function Page() {
  return (
    <KeyboardGuide id="f65">
      <h2>Is it the same for the F65 Pro?</h2>
      <p>
        The F65 Pro has a knob, one key less, and letters that light up. The app knows it too: <Link href="/?keyboard=f65pro">open the F65 Pro</Link>. A connected
        keyboard says by itself which one it is. The knob keeps doing what it does now.
      </p>

      <h2>Where are the F keys?</h2>
      <p>Hold Fn and press a number: 1 is F1, and so on up to = for F12. You can put them, or anything else, on other keys in the app.</p>
    </KeyboardGuide>
  );
}
