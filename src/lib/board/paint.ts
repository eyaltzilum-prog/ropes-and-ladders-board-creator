import { CELLS, GRID_MM, PAGE_MM, cellByNumber, tileOf } from "./geometry.ts";
import { photoLayout } from "./framing.ts";
import { dominantRtl, wrapText } from "./textwrap.ts";
import type { BoardDesign, Framing, TextObject } from "./types.ts";

export type PaintPlacement = {
  square: number;
  image: CanvasImageSource;
  photoWidth: number;
  photoHeight: number;
  framing: Framing;
};

export const themeImageCache = new Map<string, HTMLImageElement>();

export function loadThemeImage(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  const cached = themeImageCache.get(src);
  if (cached?.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      themeImageCache.set(src, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

type PaintArgs = {
  width: number;
  height: number;
  design: BoardDesign;
  background: CanvasImageSource | null;
  mode: "editor" | "export";
  placements?: PaintPlacement[];
  texts?: TextObject[];
};

function hexAlpha(hex: string, alpha: number): string {
  const h = hex.replace("#", "");
  const n = Number.parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function trace(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[]) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
}

function walk(points: { x: number; y: number }[], step: number) {
  const out: { x: number; y: number; nx: number; ny: number; d: number }[] = [];
  if (points.length < 2) return out;
  let dist = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.ceil(len / step));
    for (let s = 0; s < n; s++) {
      const t = s / n;
      const x = a.x + (b.x - a.x) * t;
      const y = a.y + (b.y - a.y) * t;
      out.push({ x, y, nx: -(b.y - a.y) / (len || 1), ny: (b.x - a.x) / (len || 1), d: dist + len * t });
    }
  }
  const last = points[points.length - 1];
  const prev = out[out.length - 1];
  out.push({ x: last.x, y: last.y, nx: prev?.nx ?? 1, ny: prev?.ny ?? 0, d: dist + Math.hypot(last.x - points[points.length - 2].x, last.y - points[points.length - 2].y) });
  return out;
}

function boardFont(text: TextObject, fontPx: number): string {
  const family = text.fontFamily === "Nunito" ? "Nunito, sans-serif" : '"Noto Sans Hebrew", Nunito, sans-serif';
  return `${text.bold ? 800 : 700} ${fontPx}px ${family}`;
}

export async function ensureFonts(): Promise<void> {
  if (typeof document === "undefined") return;
  await Promise.all([
    document.fonts.load("700 32px Nunito"),
    document.fonts.load("800 32px Nunito"),
    document.fonts.load('700 32px "Noto Sans Hebrew"'),
    document.fonts.load('800 32px "Noto Sans Hebrew"'),
  ]);
  await document.fonts.ready;
}

function drawCover(ctx: CanvasRenderingContext2D, img: CanvasImageSource, w: number, h: number) {
  const iw = "width" in img ? Number(img.width) : w;
  const ih = "height" in img ? Number(img.height) : h;
  const ir = iw / ih;
  const r = w / h;
  let dw = w;
  let dh = h;
  let dx = 0;
  let dy = 0;
  if (ir > r) {
    dh = h;
    dw = h * ir;
    dx = (w - dw) / 2;
  } else {
    dw = w;
    dh = w / ir;
    dy = (h - dh) / 2;
  }
  ctx.drawImage(img, dx, dy, dw, dh);
}

function drawLadder(
  ctx: CanvasRenderingContext2D,
  pts: { x: number; y: number }[],
  scale: number,
  rail: string,
  rung: string,
) {
  const samples = walk(pts, 1.15);
  const off = 2.35;
  const left = samples.map((s) => ({ x: (s.x + s.nx * off) * scale, y: (s.y + s.ny * off) * scale }));
  const right = samples.map((s) => ({ x: (s.x - s.nx * off) * scale, y: (s.y - s.ny * off) * scale }));
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(27,36,64,0.28)";
  ctx.shadowBlur = 1.4 * scale;
  ctx.shadowOffsetY = 0.45 * scale;
  ctx.strokeStyle = rail;
  ctx.lineWidth = 1.85 * scale;
  trace(ctx, left);
  ctx.stroke();
  trace(ctx, right);
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = rung;
  ctx.lineWidth = 1.15 * scale;
  samples.forEach((s, i) => {
    if (i % 4 !== 0) return;
    ctx.beginPath();
    ctx.moveTo((s.x + s.nx * off) * scale, (s.y + s.ny * off) * scale);
    ctx.lineTo((s.x - s.nx * off) * scale, (s.y - s.ny * off) * scale);
    ctx.stroke();
  });
  ctx.restore();
}

function drawSnake(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], scale: number, a: string, b: string) {
  const px = pts.map((p) => ({ x: p.x * scale, y: p.y * scale }));
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.shadowColor = "rgba(27,36,64,0.3)";
  ctx.shadowBlur = 1.5 * scale;
  ctx.shadowOffsetY = 0.4 * scale;
  ctx.strokeStyle = a;
  ctx.lineWidth = 7 * scale;
  trace(ctx, px);
  ctx.stroke();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = b;
  ctx.lineWidth = 2.1 * scale;
  ctx.setLineDash([3.1 * scale, 2.3 * scale]);
  trace(ctx, px);
  ctx.stroke();
  ctx.setLineDash([]);
  const head = px[0];
  const neck = px[Math.min(1, px.length - 1)];
  const ang = Math.atan2(head.y - neck.y, head.x - neck.x);
  ctx.translate(head.x, head.y);
  ctx.rotate(ang);
  ctx.fillStyle = a;
  ctx.beginPath();
  ctx.ellipse(1.2 * scale, 0, 6 * scale, 4.3 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fffaf3";
  ctx.beginPath();
  ctx.arc(2.1 * scale, -1.45 * scale, 1.05 * scale, 0, Math.PI * 2);
  ctx.arc(2.1 * scale, 1.45 * scale, 1.05 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#1b2440";
  ctx.beginPath();
  ctx.arc(2.45 * scale, -1.45 * scale, 0.48 * scale, 0, Math.PI * 2);
  ctx.arc(2.45 * scale, 1.45 * scale, 0.48 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#e25b45";
  ctx.lineWidth = 0.45 * scale;
  ctx.beginPath();
  ctx.moveTo(5.6 * scale, 0);
  ctx.lineTo(8.6 * scale, -1.15 * scale);
  ctx.moveTo(5.6 * scale, 0);
  ctx.lineTo(8.6 * scale, 1.15 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawRope(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], scale: number, a: string, b: string) {
  const samples = walk(pts, 1.05);
  ctx.save();
  samples.forEach((s, i) => {
    const twist = Math.sin(s.d * 0.85) * 1.35;
    ctx.fillStyle = i % 2 === 0 ? a : b;
    ctx.beginPath();
    ctx.arc((s.x + s.nx * twist) * scale, (s.y + s.ny * twist) * scale, 1.85 * scale, 0, Math.PI * 2);
    ctx.fill();
  });
  for (const end of [samples[0], samples[samples.length - 1]]) {
    if (!end) continue;
    ctx.fillStyle = b;
    ctx.beginPath();
    ctx.arc(end.x * scale, end.y * scale, 2.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fffaf3";
    ctx.lineWidth = 0.35 * scale;
    ctx.stroke();
  }
  ctx.restore();
}

function drawVine(ctx: CanvasRenderingContext2D, pts: { x: number; y: number }[], scale: number, a: string, b: string) {
  const px = pts.map((p) => ({ x: p.x * scale, y: p.y * scale }));
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = a;
  ctx.lineWidth = 4.4 * scale;
  trace(ctx, px);
  ctx.stroke();
  ctx.strokeStyle = b;
  ctx.lineWidth = 1.5 * scale;
  trace(ctx, px);
  ctx.stroke();
  const samples = walk(pts, 1.2);
  samples.forEach((s, i) => {
    if (i % 5 !== 2) return;
    ctx.save();
    ctx.translate(s.x * scale, s.y * scale);
    ctx.rotate(Math.atan2(s.ny, s.nx));
    ctx.fillStyle = i % 2 ? b : a;
    ctx.beginPath();
    ctx.ellipse(2.4 * scale, 0, 3.3 * scale, 1.45 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
  ctx.restore();
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function drawNumber(ctx: CanvasRenderingContext2D, cell: (typeof CELLS)[number], sx: number, sy: number) {
  const label = String(cell.number);
  const fontPx = 3.15 * sy;
  ctx.font = `800 ${fontPx}px Nunito, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText(label).width;
  const x = (cell.x + 0.65) * sx;
  const y = (cell.y + 0.5) * sy;
  const w = tw + 1.5 * sx;
  const h = 4.15 * sy;
  roundRect(ctx, x, y, w, h, 0.9 * sy);
  ctx.fillStyle = "rgba(255,250,243,0.96)";
  ctx.fill();
  ctx.lineWidth = 0.22 * sy;
  ctx.strokeStyle = "rgba(27,36,64,0.28)";
  ctx.stroke();
  ctx.fillStyle = "#1b2440";
  ctx.fillText(label, x + 0.75 * sx, y + h / 2);
}

function drawChip(
  ctx: CanvasRenderingContext2D,
  cell: (typeof CELLS)[number],
  label: string,
  dir: "up" | "down" | "end",
  sx: number,
  sy: number,
) {
  ctx.font = `800 ${2.45 * sy}px Nunito, sans-serif`;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  const tw = ctx.measureText(label).width;
  const w = tw + (dir === "end" ? 1.4 : 3.3) * sx;
  const h = 3.6 * sy;
  const x = (cell.x + cell.w - 0.55) * sx - w;
  const y = (cell.y + cell.h - 0.5) * sy - h;
  roundRect(ctx, x, y, w, h, 0.8 * sy);
  ctx.fillStyle = "rgba(255,250,243,0.94)";
  ctx.fill();
  ctx.lineWidth = 0.25 * sy;
  ctx.strokeStyle = "rgba(27,36,64,0.35)";
  ctx.stroke();
  const midY = y + h / 2;
  if (dir !== "end") {
    ctx.fillStyle = "#1b2440";
    ctx.beginPath();
    const tx = x + 1.15 * sx;
    const s = 0.85 * sy;
    if (dir === "up") {
      ctx.moveTo(tx, midY - s);
      ctx.lineTo(tx + s, midY + s * 0.7);
      ctx.lineTo(tx - s, midY + s * 0.7);
    } else {
      ctx.moveTo(tx, midY + s);
      ctx.lineTo(tx + s, midY - s * 0.7);
      ctx.lineTo(tx - s, midY - s * 0.7);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "#1b2440";
  ctx.fillText(label, x + (dir === "end" ? 0.7 : 2.3) * sx, midY);
}

function drawTexts(ctx: CanvasRenderingContext2D, texts: TextObject[], sx: number, sy: number) {
  for (const text of texts) {
    if (!text.text.trim()) continue;
    const fontPx = text.fontSize * sy;
    ctx.save();
    ctx.font = boardFont(text, fontPx);
    ctx.direction = dominantRtl(text.text) ? "rtl" : "ltr";
    const maxW = text.width * sx;
    const lines = wrapText(text.text, maxW, (s) => ctx.measureText(s).width);
    const lineH = fontPx * 1.28;
    const blockH = lines.length * lineH;
    const boxW = maxW;
    const cx = text.x * sx;
    const cy = text.y * sy;
    ctx.translate(cx, cy);
    ctx.rotate((text.rotation * Math.PI) / 180);
    if (text.plate) {
      const padX = 1.3 * sx;
      const padY = 0.7 * sy;
      roundRect(ctx, -boxW / 2 - padX, -blockH / 2 - padY, boxW + padX * 2, blockH + padY * 2, 1.4 * sy);
      ctx.fillStyle = "rgba(255,250,243,0.9)";
      ctx.fill();
    }
    ctx.textBaseline = "middle";
    ctx.fillStyle = text.color;
    if (text.shadow) {
      ctx.shadowColor = "rgba(27,36,64,0.35)";
      ctx.shadowBlur = fontPx * 0.12;
      ctx.shadowOffsetY = fontPx * 0.06;
    }
    lines.forEach((line, i) => {
      const ay = -blockH / 2 + lineH * i + lineH / 2;
      const ax = text.align === "center" ? 0 : text.align === "right" ? boxW / 2 : -boxW / 2;
      ctx.textAlign = text.align;
      if (text.outlineWidth > 0) {
        ctx.lineWidth = text.outlineWidth * sy;
        ctx.strokeStyle = text.outlineColor;
        ctx.lineJoin = "round";
        ctx.strokeText(line, ax, ay);
      }
      ctx.fillText(line, ax, ay);
    });
    ctx.restore();
  }
}

export function paintBoard(ctx: CanvasRenderingContext2D, args: PaintArgs) {
  const { width, height, design } = args;
  const sx = width / PAGE_MM.width;
  const sy = height / PAGE_MM.height;
  const scale = (sx + sy) / 2;
  ctx.clearRect(0, 0, width, height);
  const gradient = ctx.createLinearGradient(0, 0, 0, height);
  gradient.addColorStop(0, design.fallback[0]);
  gradient.addColorStop(1, design.fallback[1]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, width, height);
  if (args.background) drawCover(ctx, args.background, width, height);

  const routeSet = new Set(design.routeSquares);
  for (const cell of CELLS) {
    const tile = tileOf(cell);
    roundRect(ctx, tile.x * sx, tile.y * sy, tile.w * sx, tile.h * sy, 1.1 * scale);
    ctx.fillStyle = hexAlpha(design.squares[cell.number - 1] ?? "#fff", 0.9);
    ctx.fill();
    if (args.mode === "editor" && routeSet.has(cell.number)) {
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = "rgba(176, 42, 42, 0.45)";
      ctx.lineWidth = 0.45 * scale;
      const x0 = tile.x * sx;
      const y0 = tile.y * sy;
      const x1 = (tile.x + tile.w) * sx;
      const y1 = (tile.y + tile.h) * sy;
      for (let d = -tile.h; d < tile.w + tile.h; d += 2.2) {
        ctx.beginPath();
        ctx.moveTo(x0 + d * sx, y0);
        ctx.lineTo(x0 + (d - tile.h) * sx, y1);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  for (const route of design.routes) {
    if (route.look === "ladder") drawLadder(ctx, route.points, scale, design.ladderRail, design.ladderRung);
    else if (route.look === "snake") drawSnake(ctx, route.points, scale, design.downA, design.downB);
    else if (route.look === "vine") drawVine(ctx, route.points, scale, design.downA, design.downB);
    else drawRope(ctx, route.points, scale, design.downA, design.downB);
  }

  for (const route of design.routes) {
    const start = cellByNumber(route.from);
    const end = cellByNumber(route.to);
    if (route.kind === "ladder") {
      drawChip(ctx, start, String(route.to), "up", sx, sy);
      drawChip(ctx, end, String(route.from), "end", sx, sy);
    } else {
      drawChip(ctx, start, String(route.to), "down", sx, sy);
      drawChip(ctx, end, String(route.from), "end", sx, sy);
    }
  }

  for (const extra of design.extras) {
    if (routeSet.has(extra)) continue;
    const cell = cellByNumber(extra);
    const cx = (cell.x + cell.w / 2) * sx;
    const cy = (cell.y + cell.h * 0.58) * sy;
    const rad = 4.3 * scale;
    if (extra === 100 || extra === design.extras[design.extras.length - 1]) {
      drawStar(ctx, cx, cy, rad);
      ctx.fillStyle = "#e2b33c";
      ctx.fill();
      ctx.lineWidth = 0.35 * scale;
      ctx.strokeStyle = "#fffaf3";
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fillStyle = "#2f9e6b";
      ctx.fill();
      ctx.fillStyle = "#fffaf3";
      ctx.beginPath();
      ctx.moveTo(cx - rad * 0.28, cy - rad * 0.42);
      ctx.lineTo(cx + rad * 0.48, cy);
      ctx.lineTo(cx - rad * 0.28, cy + rad * 0.42);
      ctx.closePath();
      ctx.fill();
    }
  }

  ctx.strokeStyle = "rgba(255,250,243,0.92)";
  ctx.lineWidth = 1.15 * scale;
  ctx.strokeRect(
    (GRID_MM.x - 0.7) * sx,
    (GRID_MM.y - 0.7) * sy,
    (GRID_MM.width + 1.4) * sx,
    (GRID_MM.height + 1.4) * sy,
  );
  ctx.strokeStyle = hexAlpha(design.grid, 0.85);
  ctx.lineWidth = 0.45 * scale;
  ctx.strokeRect(
    (GRID_MM.x - 1.5) * sx,
    (GRID_MM.y - 1.5) * sy,
    (GRID_MM.width + 3) * sx,
    (GRID_MM.height + 3) * sy,
  );

  if (args.mode !== "export") return;

  for (const placement of args.placements ?? []) {
    const cell = cellByNumber(placement.square);
    const tile = tileOf(cell);
    const dest = { w: tile.w * sx, h: tile.h * sy };
    const layout = photoLayout(dest, { width: placement.photoWidth, height: placement.photoHeight }, placement.framing);
    ctx.save();
    ctx.beginPath();
    ctx.rect(tile.x * sx, tile.y * sy, dest.w, dest.h);
    ctx.clip();
    ctx.translate(tile.x * sx + layout.cx, tile.y * sy + layout.cy);
    ctx.rotate((placement.framing.rotation * Math.PI) / 180);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(placement.image, -layout.dw / 2, -layout.dh / 2, layout.dw, layout.dh);
    ctx.restore();
  }

  for (const cell of CELLS) drawNumber(ctx, cell, sx, sy);
  drawTexts(ctx, args.texts ?? [], sx, sy);
}
