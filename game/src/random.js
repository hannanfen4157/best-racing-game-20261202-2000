// A tiny seeded random generator (mulberry32) so the track decorations, the
// AI wobble and the screenshot scenes are the same on every run from the
// same seed, while a real race still feels different each time it is played.

/** Make a generator that returns a float in [0, 1) from an integer seed. */
export function makeRng(seed) {
  let state = seed >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pick a float in [min, max) from a generator. */
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

/** Pick an integer in [min, max] from a generator. */
export function rangeInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

/** Pick one item from an array with a generator. */
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length)];
}
