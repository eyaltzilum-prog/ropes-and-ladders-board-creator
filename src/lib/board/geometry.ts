export const PAGE_MM = { width: 400, height: 300 } as const;
export const GRID_MM = { x: 20, y: 22, width: 360, height: 256 } as const;
export const CELL_MM = { width: 36, height: 25.6 } as const;
export const GROUT_MM = 0.45;

export type Pt = { x: number; y: number };

export type Cell = {
  number: number;
  rowFromTop: number;
  rowFromBottom: number;
  columnFromLeft: number;
  x: number;
  y: number;
  w: number;
  h: number;
};

function buildCells(): Cell[] {
  const cells: Cell[] = [];
  for (let n = 1; n <= 100; n++) {
    const rowFromBottom = Math.floor((n - 1) / 10);
    const pos = (n - 1) % 10;
    const columnFromLeft = rowFromBottom % 2 === 0 ? pos : 9 - pos;
    const rowFromTop = 9 - rowFromBottom;
    cells.push({
      number: n,
      rowFromBottom,
      rowFromTop,
      columnFromLeft,
      x: GRID_MM.x + columnFromLeft * CELL_MM.width,
      y: GRID_MM.y + rowFromTop * CELL_MM.height,
      w: CELL_MM.width,
      h: CELL_MM.height,
    });
  }
  return cells;
}

export const CELLS: Cell[] = buildCells();

export function cellByNumber(n: number): Cell {
  const cell = CELLS[n - 1];
  if (!cell || cell.number !== n) throw new Error(`Missing square ${n}`);
  return cell;
}

export function numberAt(rowFromBottom: number, columnFromLeft: number): number {
  const pos = rowFromBottom % 2 === 0 ? columnFromLeft : 9 - columnFromLeft;
  return rowFromBottom * 10 + pos + 1;
}

export function centerOf(cell: Cell): Pt {
  return { x: cell.x + cell.w / 2, y: cell.y + cell.h / 2 };
}

export function tileOf(cell: Cell): { x: number; y: number; w: number; h: number } {
  return {
    x: cell.x + GROUT_MM,
    y: cell.y + GROUT_MM,
    w: cell.w - GROUT_MM * 2,
    h: cell.h - GROUT_MM * 2,
  };
}

/** Squares from `from` to `to` along one column, inclusive. */
export function columnRun(from: number, to: number): number[] {
  const a = cellByNumber(from);
  const b = cellByNumber(to);
  if (a.columnFromLeft !== b.columnFromLeft) {
    throw new Error(`Squares ${from} and ${to} are not in the same column`);
  }
  const step = a.rowFromBottom <= b.rowFromBottom ? 1 : -1;
  const out: number[] = [];
  for (let row = a.rowFromBottom; ; row += step) {
    out.push(numberAt(row, a.columnFromLeft));
    if (row === b.rowFromBottom) break;
  }
  return out;
}

/** Polyline through square centers, bowed sideways by `bulge` millimetres. */
export function routeThrough(numbers: number[], bulge: number): Pt[] {
  const pts = numbers.map((n) => centerOf(cellByNumber(n)));
  if (pts.length < 2 || Math.abs(bulge) < 0.01) return pts;
  const a = pts[0];
  const b = pts[pts.length - 1];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len;
  const py = dx / len;
  return pts.map((p, i) => {
    const t = i / (pts.length - 1);
    const mag = Math.sin(t * Math.PI) * bulge;
    return { x: p.x + px * mag, y: p.y + py * mag };
  });
}

export function pixelSize(dpi: number): { width: number; height: number } {
  return {
    width: Math.round((PAGE_MM.width / 25.4) * dpi),
    height: Math.round((PAGE_MM.height / 25.4) * dpi),
  };
}

export function cellAt(xMm: number, yMm: number): Cell | null {
  for (const cell of CELLS) {
    if (xMm >= cell.x && xMm < cell.x + cell.w && yMm >= cell.y && yMm < cell.y + cell.h) return cell;
  }
  return null;
}
