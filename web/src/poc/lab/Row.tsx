'use client';

import type { ReactNode } from 'react';
import { Owned, type MenuItem } from '@/ui/Owned';
import type { Part } from './lamps';
import { Dots } from './parts';

/** What can be done with something people made. */
export interface Own {
  name: string;
  /** Just made, so it asks for a name at once. */
  fresh?: boolean;
  longest?: number;
  items?: readonly MenuItem[];
  rename(name: string): void;
  remove(): void;
}

/** A row with its menu, and with a field in its place while it's renamed. */
export function OwnRow({ own, art, children }: { own?: Own; art?: ReactNode; children: ReactNode }) {
  if (!own) return children;
  return (
    <Owned name={own.name} fresh={own.fresh} longest={own.longest} items={own.items} onName={own.rename} onDelete={own.remove} className="own-row">
      {(field) =>
        field ? (
          <div className="row naming">
            {field}
            {art}
          </div>
        ) : (
          children
        )
      }
    </Owned>
  );
}

/** A scene is all of its lights: the keys, the sides next to them, and the badge strip below. */
export function Art({ art, parts }: { art: ReactNode; parts?: readonly Part[] }) {
  if (!parts) return <Dots>{art}</Dots>;
  const [edge, badge] = (['edge', 'badge'] as const).map((id) => parts.find((p) => p.id === id)?.art);
  return (
    <span className="scene-art">
      {edge && <span className="side">{edge}</span>}
      <Dots>{art}</Dots>
      {edge && <span className="side">{edge}</span>}
      {badge && <span className="badge">{badge}</span>}
    </span>
  );
}
