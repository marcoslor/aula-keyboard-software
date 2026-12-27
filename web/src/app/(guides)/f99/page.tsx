import Link from 'next/link';
import { KeyboardGuide } from '../KeyboardGuide';
import { guide } from '../guide';

export const metadata = guide(
  '/f99',
  'AULA F99 and F99 Pro Software for Mac, Windows and Linux, No Download',
  'Change the RGB lighting, keys and macros of an AULA F99 or F99 Pro from your browser, with no driver to install. Plus every AULA F99 Fn shortcut.',
);

export default function Page() {
  return (
    <KeyboardGuide id="f99">
      <h2>Is it the same for the F99 Pro?</h2>
      <p>
        The F99 Pro has its own layout, with a knob, a calculator key and the light strip beside Esc. The app knows it too:{' '}
        <Link href="/?keyboard=f99pro">open the F99 Pro</Link>. A connected keyboard says by itself which one it is. The knob keeps doing what it does now.
      </p>

      <h2>Does light shine through the letters?</h2>
      <p>
        Only on the versions with letters on the front of the keycaps, like the Graphite Gradient. On the others the letters are solid plastic, and the light
        shows around the keys. The 3D keyboard follows the version you pick.
      </p>
    </KeyboardGuide>
  );
}
