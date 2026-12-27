/** When it's fair to ask someone for a coffee: once they have come back for a while and got something out of it. */

export interface Fondness {
  /** Different days they came by, and the last of them. */
  days: number;
  last: string;
  saves: number;
  /** How often they were asked, and when. */
  asked: number;
  askedAt: number;
}

export const STRANGER: Fondness = { days: 0, last: '', saves: 0, asked: 0, askedAt: 0 };

const DAYS = 3;
const SAVES = 3;
/** Once more after "not now", and then never again. */
const AGAIN_MS = 30 * 24 * 3600 * 1000;
const TIMES = 2;

export function cameBy(f: Fondness, now = new Date()): Fondness {
  const today = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
  return f.last === today ? f : { ...f, days: f.days + 1, last: today };
}

export const mayAsk = (f: Fondness, now = Date.now()): boolean =>
  f.days >= DAYS && f.saves >= SAVES && f.asked < TIMES && (!f.asked || now - f.askedAt > AGAIN_MS);

export const askedNow = (f: Fondness, now = Date.now()): Fondness => ({ ...f, asked: f.asked + 1, askedAt: now });
/** They clicked through, so that's settled. */
export const thanked = (f: Fondness): Fondness => ({ ...f, asked: TIMES });
