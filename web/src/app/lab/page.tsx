import type { Metadata } from 'next';
import { Lab } from '@/poc/lab/Lab';
import '@/poc/lab/lab.css';

export const metadata: Metadata = { title: 'Layout prototypes', robots: { index: false } };

export default function Page() {
  return <Lab />;
}
