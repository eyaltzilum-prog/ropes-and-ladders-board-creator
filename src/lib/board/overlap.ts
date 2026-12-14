import { CELLS, type Pt } from "./geometry.ts";

export function samplePolyline(points: Pt[], step: number): Pt[] {
  if (points.length === 0) return [];
  const out: Pt[] = [points[0]];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(len / step));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return out;
}

function circleHitsRect(cx: number, cy: number, r: number, x: number, y: number, w: number, h: number): boolean {
  const nx = Math.max(x, Math.min(cx, x + w));
  const ny = Math.max(y, Math.min(cy, y + h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

/** Squares whose tile is crossed by a stroke of the given width, in millimetres. */
export function cellsUnderStroke(points: Pt[], strokeMm: number): number[] {
  const samples = samplePolyline(points, 0.65);
  const radius = strokeMm / 2;
  const hit = new Set<number>();
  for (const point of samples) {
    for (const cell of CELLS) {
      if (circleHitsRect(point.x, point.y, radius, cell.x, cell.y, cell.w, cell.h)) hit.add(cell.number);
    }
  }
  return [...hit].sort((a, b) => a - b);
}
