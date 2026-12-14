import { CELL_MM } from "./geometry.ts";
import { DEFAULT_FRAMING, type Framing } from "./types.ts";

export { DEFAULT_FRAMING };

export function clampFrame(framing: Framing): Framing {
  return {
    scale: Math.min(3, Math.max(1, framing.scale)),
    ox: Math.min(0.7, Math.max(-0.7, framing.ox)),
    oy: Math.min(0.7, Math.max(-0.7, framing.oy)),
    rotation: framing.rotation,
  };
}

export function photoLayout(
  square: { w: number; h: number },
  image: { width: number; height: number },
  framing: Framing,
): { dw: number; dh: number; left: number; top: number; cx: number; cy: number } {
  const cover = Math.max(square.w / image.width, square.h / image.height);
  const dw = image.width * cover * framing.scale;
  const dh = image.height * cover * framing.scale;
  const cx = square.w / 2 + framing.ox * square.w;
  const cy = square.h / 2 + framing.oy * square.h;
  return { dw, dh, left: cx - dw / 2, top: cy - dh / 2, cx, cy };
}

/** True when the source must be scaled up to fill the printed square at this DPI. */
export function isSoft(
  photo: { width: number; height: number },
  framing: Framing,
  dpi: number,
): boolean {
  const printW = (CELL_MM.width / 25.4) * dpi;
  const printH = (CELL_MM.height / 25.4) * dpi;
  const cover = Math.max(printW / photo.width, printH / photo.height);
  return cover * framing.scale > 1.02;
}
