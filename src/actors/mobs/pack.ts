import type { Creature } from './creature';

/** Group manners: only a few may attack at once, the rest circle and threaten. */
const holders = new Map<Creature, { left: number; ranged: boolean }>();

export const pack = {
  /** Asks for permission to attack. It lapses by itself, so nobody can hog it. */
  ask(c: Creature, ranged = false): boolean {
    if (holders.has(c)) return true;
    let melee = 0, far = 0;
    for (const [k, h] of holders) { if (!k.alive) holders.delete(k); else if (h.ranged) far++; else melee++; }
    if (ranged ? far >= 1 : melee >= (c.tier >= 4 ? 3 : 2) + c.packRoom) return false;
    holders.set(c, { left: 5, ranged });
    return true;
  },
  done(c: Creature) { holders.delete(c); },
  tick(dt: number) { for (const [k, h] of holders) if ((h.left -= dt) <= 0 || !k.alive) holders.delete(k); },
  get attacking() { return holders.size; },
};
