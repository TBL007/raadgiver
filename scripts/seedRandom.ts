/**
 * Tiny deterministic random generator for the seed. The same fixed seed always
 * produces the same bookings, so counts and links are reproducible, while the
 * dates stay relative to "now".
 *
 * mulberry32 is a public-domain 32-bit generator by Tommy Ettinger.
 */
export type Random = {
  /** Float in [0, 1). */
  next(): number;
  /** Integer in [min, max]. */
  int(min: number, max: number): number;
  /** True with the given probability. */
  chance(probability: number): boolean;
  pick<T>(items: readonly T[]): T;
  shuffle<T>(items: readonly T[]): T[];
};

export function createRandom(seed: number): Random {
  let state = seed >>> 0;

  function next(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);

    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(min: number, max: number): number {
    return min + Math.floor(next() * (max - min + 1));
  }

  function pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error("Cannot pick from an empty list");
    }

    return items[int(0, items.length - 1)];
  }

  function shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];

    for (let index = copy.length - 1; index > 0; index -= 1) {
      const swap = int(0, index);
      [copy[index], copy[swap]] = [copy[swap], copy[index]];
    }

    return copy;
  }

  return {
    next,
    int,
    chance: (probability) => next() < probability,
    pick,
    shuffle,
  };
}
