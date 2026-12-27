import type { Metadata, Viewport } from 'next';
import { Archivo, Mona_Sans } from 'next/font/google';
import { SITE } from '@/lib/site';
import './globals.css';

const mona = Mona_Sans({ subsets: ['latin'], axes: ['wdth'], variable: '--font-app' });
/** The letters on the 3D keyboard, which are closer to the real ones. */
const archivo = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font-archivo' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} for Mac, Windows and Linux`, template: `%s | ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: { type: 'website', siteName: SITE.name },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${mona.variable} ${archivo.variable}`}>
      <body>{children}</body>
    </html>
  );
}
