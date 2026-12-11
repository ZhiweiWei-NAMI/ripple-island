/** Field paper shares the actual laid-out safe region. This module neither
 * sizes gameplay hit targets nor projects any 3D object. */
export type PaperBox = { left: number; top: number; right: number; bottom: number };
export type PaperOffset = { x: number; y: number };
export const paperWidth = (b: PaperBox) => b.right - b.left;
export const paperHeight = (b: PaperBox) => b.bottom - b.top;
export const movePaper = (b: PaperBox, x: number, y: number): PaperBox =>
  ({ left: b.left + x, right: b.right + x, top: b.top + y, bottom: b.bottom + y });

export function papersOverlap(a: PaperBox, b: PaperBox, margin = 0) {
  const epsilon = .01;
  return a.left < b.right + margin - epsilon && a.right > b.left - margin + epsilon &&
    a.top < b.bottom + margin - epsilon && a.bottom > b.top - margin + epsilon;
}

/** Prefer the art-directed position. After content wrapping, slide the
 * already measured card to the closest available edge. Never choose a
 * knowingly overlapping fallback, including when the only remaining slot
 * is narrower than the content or outside a safe inset. */
export function fitPaper(preferred: PaperBox, safe: PaperBox, blocks: readonly PaperBox[],
  gap = 5, verticalOnly = false): PaperOffset | null {
  const w = paperWidth(preferred), h = paperHeight(preferred);
  if (w <= 0 || h <= 0 || w > paperWidth(safe) || h > paperHeight(safe)) return null;
  const limitX = (x: number) => Math.max(safe.left, Math.min(safe.right - w, x));
  const limitY = (y: number) => Math.max(safe.top, Math.min(safe.bottom - h, y));
  const xs = verticalOnly ? [limitX(preferred.left)] :
    [preferred.left, safe.left, safe.right - w, ...blocks.flatMap(b => [b.left - w - gap, b.right + gap])].map(limitX);
  const ys = [preferred.top, safe.top, safe.bottom - h, ...blocks.flatMap(b => [b.top - h - gap, b.bottom + gap])].map(limitY);
  let best: PaperOffset | null = null, score = Infinity;
  for (const x of new Set(xs)) for (const y of new Set(ys)) {
    const offset = { x: x - preferred.left, y: y - preferred.top };
    const cost = Math.abs(offset.x) * 1.2 + Math.abs(offset.y);
    if (cost >= score) continue;
    const trial = movePaper(preferred, offset.x, offset.y);
    if (blocks.some(b => papersOverlap(trial, b, gap))) continue;
    best = offset; score = cost;
    if (cost === 0) return best;
  }
  return best;
}

export function titleCapacity(full: number, brief: number, line: number): "full" | "brief" | "journal" {
  const fits = (height: number) => height > 0 && line > 0 && height <= 2 * line + .5;
  return fits(full) ? "full" : fits(brief) ? "brief" : "journal";
}
