import { KeyboardGuide } from '../KeyboardGuide';
import { guide } from '../guide';

export const metadata = guide(
  '/f108',
  'AULA F108 Software for Mac, Windows and Linux, No Download',
  'Change the RGB lighting, keys and macros of an AULA F108 from your browser, with no driver to install. Plus every AULA F108 Fn shortcut.',
);

export default function Page() {
  return (
    <KeyboardGuide id="f108">
      <h2>F108 or F108 Pro?</h2>
      <p>
        This is for the F108 without a screen. The F108 Pro and F108 Pro V2 have other electronics inside, so they don’t work here. AULA has{' '}
        <a href="https://www.aulastar.com/aula-hub/">a web app of its own</a> for those.
      </p>
    </KeyboardGuide>
  );
}
