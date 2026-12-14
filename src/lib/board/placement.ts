import { DEFAULT_FRAMING, type Framing, type Placement } from "./types.ts";

export type PhotoRef = { id: string; addedAt: number };

export function evenPick(squares: number[], count: number): number[] {
  if (count <= 0) return [];
  if (count >= squares.length) return [...squares];
  if (count === 1) return [squares[Math.floor((squares.length - 1) / 2)]];
  const used = new Set<number>();
  const picked: number[] = [];
  for (let i = 0; i < count; i++) {
    let idx = Math.round((i * (squares.length - 1)) / (count - 1));
    if (used.has(idx)) {
      let left = idx - 1;
      let right = idx + 1;
      while (used.has(idx) && (left >= 0 || right < squares.length)) {
        if (right < squares.length && !used.has(right)) {
          idx = right;
          break;
        }
        if (left >= 0 && !used.has(left)) {
          idx = left;
          break;
        }
        left -= 1;
        right += 1;
      }
    }
    used.add(idx);
    picked.push(squares[idx]);
  }
  return picked;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  const rand = mulberry32(seed || 1);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export type Plan =
  | { ok: true; placements: Placement[]; placed: number; locked: number; mode: "even" | "shuffle" }
  | { ok: false; message: string };

export function planDistribution(opts: {
  eligible: number[];
  photos: PhotoRef[];
  placements: Placement[];
  seed: number | null;
}): Plan {
  if (opts.photos.length === 0) {
    return { ok: false, message: "Add children’s photos first. You can place up to 35." };
  }
  const eligible = new Set(opts.eligible);
  const locked = opts.placements.filter((p) => p.locked && eligible.has(p.square));
  const lockedIds = new Set(locked.map((p) => p.photoId));
  const lockedSquares = new Set(locked.map((p) => p.square));
  const free = opts.eligible.filter((n) => !lockedSquares.has(n));
  const pool = opts.photos
    .filter((p) => !lockedIds.has(p.id))
    .sort((a, b) => a.addedAt - b.addedAt || a.id.localeCompare(b.id));
  if (pool.length > free.length) {
    const short = pool.length - free.length;
    return {
      ok: false,
      message: `Not enough room. ${pool.length} children still need a square and only ${free.length} photo-safe squares are open. Remove ${short}, unlock a square, or switch design. Nothing was moved.`,
    };
  }
  const mode = opts.seed == null ? "even" : "shuffle";
  const chosen = opts.seed == null ? evenPick(free, pool.length) : seededShuffle(free, opts.seed).slice(0, pool.length);
  const framingOf = new Map(opts.placements.map((p) => [p.photoId, p.framing]));
  const next: Placement[] = locked.map((p) => ({ ...p, framing: { ...p.framing } }));
  pool.forEach((photo, i) => {
    const previous = framingOf.get(photo.id) ?? DEFAULT_FRAMING;
    next.push({
      photoId: photo.id,
      square: chosen[i],
      locked: false,
      framing: { ...previous },
    });
  });
  return { ok: true, placements: next, placed: pool.length, locked: locked.length, mode };
}

export function framingOrDefault(framing: Framing | undefined): Framing {
  return framing ? { ...framing } : { ...DEFAULT_FRAMING };
}
