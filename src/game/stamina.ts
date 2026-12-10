/** Stamina needed to *start* an action. Resource costs, hit-block costs and the
 * buffer remain separate; low stamina never eats a buffered press. */
export const MIN_STAMINA = Object.freeze({
  dodge: 19, guard: 7, arenaCut: 8, fieldCut: 0, charge: 18, glide: 21,
} as const);
