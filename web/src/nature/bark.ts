/** Strips of bark next to each other: where each one starts. */
export const BARK = { pine: 0, oak: 0.25, birch: 0.5, bare: 0.75 };

/** Bark round a trunk: once round is one strip, and the picture repeats upward every 2 metres. Needs an even number of sides. */
export const barkAt = (kind: keyof typeof BARK, round: number, up: number): [number, number] => {
  const fold = 1 - Math.abs((((round * 2) % 2) + 2) % 2 - 1); // there and back, so that no seam shows
  return [BARK[kind] + 0.008 + fold * 0.234, -up / 2];
};
