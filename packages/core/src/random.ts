const UINT32_RANGE = 2 ** 32;

/** A uniform index. The optional source lets tests and simulations replay a seed. */
export function randomIndex(size: number, rng?: () => number): number {
  if (rng) return Math.floor(rng() * size);

  const value = new Uint32Array(1);
  const limit = UINT32_RANGE - UINT32_RANGE % size;
  do {
    globalThis.crypto.getRandomValues(value);
  } while (value[0] >= limit);
  return value[0] % size;
}
