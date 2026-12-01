// Emberfall Vale — seeded randomness.
// One clear job: every random choice in the game comes from a mulberry32
// stream, so a fixed seed replays the same world, the same weather and the
// same wolf spawns. Nothing in the simulation calls Math.random.

/** A small, fast seeded PRNG. `seed` is any 32-bit integer. */
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integer in [min, max] inclusive, from `rng`. */
export function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Float in [min, max), from `rng`. */
export function randFloat(rng, min, max) {
  return min + rng() * (max - min);
}

/** One element of `items`, from `rng`. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}

/** Clamp `v` into [min, max]. */
export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

/** Linear interpolation. */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/** Distance between two points. */
export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}

/** Angle from (ax, ay) to (bx, by). */
export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}
