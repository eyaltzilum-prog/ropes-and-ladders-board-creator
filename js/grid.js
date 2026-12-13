// Grid geometry from supplied template (normalized 0-1)
export const GRID_CELLS = []; // populated from JSON logic or hardcoded for reliability

// Generate precise 10x10 zigzag
export function generateGrid() {
  const cells = [];
  const cols = 10;
  const rows = 10;
  // Physical margins matching template: ~5% sides, top/bottom adjusted
  const marginX = 0.05;
  const marginY = 0.0733;
  const cellW = 0.09;
  const cellH = 0.08533;
  const startY = 0.84133; // bottom row

  for (let n = 1; n <= 100; n++) {
    const rowFromBottom = Math.floor((n - 1) / 10);
    const posInRow = (n - 1) % 10;
    const goingRight = rowFromBottom % 2 === 0;
    const col = goingRight ? posInRow : (9 - posInRow);
    const rowFromTop = 9 - rowFromBottom;

    cells.push({
      number: n,
      col,
      rowFromTop,
      x: marginX + col * cellW,
      y: marginY + rowFromTop * cellH,
      w: cellW,
      h: cellH
    });
  }
  return cells;
}

export const cells = generateGrid();